/**
 * End-to-end check of the air-gap relay:
 * render QR frames -> decode them from the canvas -> reassemble -> decrypt -> compare records.
 *
 * Requires Playwright and a Chromium binary (see scripts/verify.mjs).
 * Run: node scripts/verify-transfer.mjs
 */
import { chromium } from 'playwright';
import jsQR from 'jsqr';
import { webcrypto } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const BASE = process.env.BEACON_URL || 'http://127.0.0.1:3000';

function crc32(input) {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i);
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

try {
  await page.goto(BASE + '/continuity', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Load demo shift', exact: true }).click();
  await page.getByRole('button', { name: 'Air-gap relay' }).click();
  await page.getByRole('button', { name: 'Prepare encrypted transfer' }).click();

  const canvas = page.locator('.qr-stage canvas');
  await canvas.waitFor({ timeout: 15000 });
  const notice = await page.locator('.mint').first().innerText();
  const total = Number(/split into (\d+) frame/.exec(notice)?.[1]);
  if (!total) throw new Error(`could not read frame count from: ${notice}`);

  const code = (await page.locator('.qr-code').innerText()).replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) throw new Error(`could not read transfer code: ${code}`);

  const parts = new Map();
  let transferId = '';
  let expectedTotal = total;
  const deadline = Date.now() + total * 900 + 8000;

  while (parts.size < expectedTotal && Date.now() < deadline) {
    const shot = await page.evaluate(() => {
      const el = document.querySelector('.qr-stage canvas');
      if (!el) return null;
      const ctx = el.getContext('2d');
      if (!ctx) return null;
      const image = ctx.getImageData(0, 0, el.width, el.height);
      let binary = '';
      const step = 0x4000;
      for (let i = 0; i < image.data.length; i += step) {
        binary += String.fromCharCode(...image.data.subarray(i, i + step));
      }
      return { data: btoa(binary), width: el.width, height: el.height };
    });
    if (shot) {
      const bytes = new Uint8ClampedArray(Buffer.from(shot.data, 'base64'));
      const found = jsQR(bytes, shot.width, shot.height, { inversionAttempts: 'dontInvert' });
      if (found?.data?.startsWith('BCN1|')) {
        const header = found.data.split('|');
        const id = header[1];
        const index = Number(header[2]);
        const count = Number(header[3]);
        const checksum = Number(header[4]);
        const chunk = header.slice(5).join('|');
        if (
          id &&
          Number.isInteger(index) &&
          Number.isInteger(count) &&
          index >= 0 &&
          index < count &&
          crc32(chunk) === checksum
        ) {
          if (transferId && transferId !== id) {
            parts.clear();
          }
          transferId = id;
          expectedTotal = count;
          parts.set(index, chunk);
        }
      }
    }
    await page.waitForTimeout(90);
  }

  if (parts.size !== expectedTotal) {
    throw new Error(`decoded ${parts.size}/${expectedTotal} QR frames before timeout`);
  }

  const sealedText = Array.from({ length: expectedTotal }, (_, index) => {
    const part = parts.get(index);
    if (part === undefined) throw new Error(`missing frame ${index}`);
    return part;
  }).join('');
  const sealed = JSON.parse(sealedText);
  if (!sealed?.ct || !sealed?.salt || !sealed?.iv) throw new Error('sealed envelope malformed');

  const material = await webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`beacon-airgap:${code}`),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const key = await webcrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: Buffer.from(sealed.salt, 'base64'),
      iterations: sealed.iterations,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plaintext = await webcrypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(sealed.iv, 'base64') },
    key,
    Buffer.from(sealed.ct, 'base64'),
  );
  const decoded = JSON.parse(new TextDecoder().decode(plaintext));
  let json;
  if (decoded.data.startsWith('GZ:')) {
    json = gunzipSync(Buffer.from(decoded.data.slice(3), 'base64')).toString();
  } else if (decoded.data.startsWith('RAW:')) {
    json = Buffer.from(decoded.data.slice(4), 'base64').toString();
  } else {
    throw new Error('unknown payload encoding');
  }
  const payload = JSON.parse(json);
  if (!Array.isArray(payload.patients) || payload.patients.length !== 3) {
    throw new Error(`expected 3 patients, got ${payload.patients?.length}`);
  }
  if (!payload.patients.some((patient) => patient.name === 'M. Alvarez')) {
    throw new Error('expected demo patient M. Alvarez in decrypted payload');
  }
  if (pageErrors.length) throw new Error(`page errors: ${pageErrors.join('; ')}`);

  console.log(
    `PASS  Air-gap transfer: ${expectedTotal} frame(s), CRC ok, AES-GCM decrypted, ${payload.patients.length} records intact (${code}).`,
  );
} catch (error) {
  console.error(`FAIL  Air-gap transfer: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
