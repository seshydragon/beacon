/**
 * Local-only cryptography for Beacon.
 *
 * Patient records never leave the device. When the operator turns on
 * "Protect patient data", the downtime log is encrypted with AES-256-GCM
 * using a key derived from a passphrase with PBKDF2-SHA-256. The passphrase
 * is never stored, and no plaintext copy is kept in localStorage.
 */

const ITERATIONS = 210_000;
const TRANSFER_ITERATIONS = 80_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type Sealed = {
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ct: string;
};

function bufferOf(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bufferOf(bytes);
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  if (!crypto?.subtle) throw new Error('Web Crypto is unavailable in this browser.');
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function createSeal(
  payload: unknown,
  passphrase: string,
  iterations = ITERATIONS,
): Promise<Sealed> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    plaintext,
  );
  return {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ciphertext)),
  };
}

export async function openSeal<T>(sealed: Sealed, passphrase: string): Promise<T> {
  const salt = b64ToBytes(sealed.salt);
  const iv = b64ToBytes(sealed.iv);
  const key = await deriveKey(passphrase, salt, sealed.iterations);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    bufferOf(b64ToBytes(sealed.ct)),
  );
  return JSON.parse(decoder.decode(plaintext)) as T;
}

/** A live key held only in memory, for an unlocked session. */
export type SessionKey = { key: CryptoKey; salt: string; iterations: number };

export async function createSessionKey(passphrase: string): Promise<SessionKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  return { key, salt: bytesToB64(salt), iterations: ITERATIONS };
}

export async function openSealWithSession<T>(
  sealed: Sealed,
  passphrase: string,
): Promise<{ data: T; session: SessionKey }> {
  const salt = b64ToBytes(sealed.salt);
  const iv = b64ToBytes(sealed.iv);
  const key = await deriveKey(passphrase, salt, sealed.iterations);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    bufferOf(b64ToBytes(sealed.ct)),
  );
  return {
    data: JSON.parse(decoder.decode(plaintext)) as T,
    session: { key, salt: sealed.salt, iterations: sealed.iterations },
  };
}

export async function sealWithSession(payload: unknown, session: SessionKey): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    session.key,
    encoder.encode(JSON.stringify(payload)),
  );
  return {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: session.iterations,
    salt: session.salt,
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ciphertext)),
  };
}

export function isSealed(value: unknown): value is Sealed {
  return (
    typeof value === 'object' &&
    value !== null &&
    'ct' in value &&
    'salt' in value &&
    'iv' in value &&
    typeof (value as Sealed).ct === 'string'
  );
}

export async function sealForTransfer(payload: unknown, code: string): Promise<Sealed> {
  return createSeal(payload, `beacon-airgap:${code}`, TRANSFER_ITERATIONS);
}

export async function openTransfer<T>(sealed: Sealed, code: string): Promise<T> {
  return openSeal<T>(sealed, `beacon-airgap:${code}`);
}

/** CRC32 for detecting QR frame corruption during an air-gapped transfer. */
export function crc32(input: string): number {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i);
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function randomCode(): string {
  const digits = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(digits, (n) => (n % 10).toString()).join('');
}

export function randomTransferId(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

/** Base64 helpers used by the air-gap transfer protocol. */
export function toBase64(bytes: Uint8Array): string {
  return bytesToB64(bytes);
}

export function fromBase64(value: string): Uint8Array {
  return b64ToBytes(value);
}
