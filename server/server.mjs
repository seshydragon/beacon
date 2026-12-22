import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClinicService } from './clinic.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  securityHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function fail(res, status, message) {
  sendJson(res, status, { error: message });
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) {
      throw Object.assign(new Error('Request body is too large.'), { status: 413 });
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Body must be a JSON object.');
    }
    return parsed;
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 });
  }
}

function openStream(req, res, service) {
  securityHeaders(res);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 1500\n\n');
  const send = (snapshot) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify({ type: 'state', state: snapshot })}\n\n`);
  };
  send(service.getState());
  const unsubscribe = service.subscribe(send);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15_000);
  const close = () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
  req.on('close', close);
  req.on('error', close);
}

function serveStatic(req, res, distDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fail(res, 405, 'Method not allowed.');
    return;
  }
  if (!fs.existsSync(distDir)) {
    fail(res, 503, 'The API is running, but no production build exists. Use the Vite dev server or run npm run build.');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    fail(res, 400, 'Bad path.');
    return;
  }
  const requested = pathname === '/' ? '/index.html' : pathname;
  const candidate = path.resolve(distDir, `.${requested}`);
  if (candidate !== distDir && !candidate.startsWith(`${distDir}${path.sep}`)) {
    fail(res, 403, 'Forbidden.');
    return;
  }
  let file = candidate;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(pathname)) {
      fail(res, 404, 'Not found.');
      return;
    }
    file = path.join(distDir, 'index.html');
  }
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    fail(res, 404, 'Not found.');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const immutable = pathname.startsWith('/assets/') && /\.[a-f0-9]{8,}\./i.test(pathname);
  securityHeaders(res);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Service-Worker-Allowed': '/',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(file).pipe(res);
}

export function createClinicServer({
  dataDir = path.resolve(ROOT, '.data'),
  delayMs = process.env.BEACON_PLAYBOOK_DELAY_MS ?? 520,
  distDir = path.join(ROOT, 'dist'),
} = {}) {
  const service = new ClinicService({ dataDir, delayMs: Number(delayMs) });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const method = req.method || 'GET';
    try {
      // A cross-site HTML form can POST without a CORS preflight. Requiring JSON
      // forces a preflight for mutations, which this same-origin API refuses.
      if (method === 'POST' && url.pathname.startsWith('/api/')) {
        const type = String(req.headers['content-type'] || '').toLowerCase();
        if (!type.startsWith('application/json')) {
          fail(res, 415, 'Clinic mutations require Content-Type: application/json.');
          return;
        }
      }
      if (url.pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          service: 'beacon-clinic-link',
          mode: 'demo',
          connectors: 6,
          time: new Date().toISOString(),
        });
        return;
      }
      if (url.pathname === '/api/clinic' && method === 'GET') {
        sendJson(res, 200, service.getState());
        return;
      }
      if (url.pathname === '/api/stream' && method === 'GET') {
        openStream(req, res, service);
        return;
      }
      if (url.pathname === '/api/clinic/connect-demo' && method === 'POST') {
        sendJson(res, 200, service.connectDemo());
        return;
      }
      if (url.pathname === '/api/clinic/disconnect' && method === 'POST') {
        sendJson(res, 200, service.disconnectDemo());
        return;
      }
      if (url.pathname === '/api/autopilot/arm' && method === 'POST') {
        const body = await readJson(req);
        sendJson(res, 200, service.arm({ confirm: body.confirm, operator: body.operator }));
        return;
      }
      if (url.pathname === '/api/autopilot/disarm' && method === 'POST') {
        const body = await readJson(req);
        sendJson(res, 200, service.disarm(body.reason || undefined));
        return;
      }
      if (url.pathname === '/api/incident/simulate' && method === 'POST') {
        sendJson(res, 202, service.simulate());
        return;
      }
      if (url.pathname === '/api/incident/reset' && method === 'POST') {
        sendJson(res, 200, service.resetDemo());
        return;
      }
      if (url.pathname === '/api/defense/shield' && method === 'POST') {
        const body = await readJson(req);
        sendJson(res, 200, service.setShield(body.raised));
        return;
      }
      if (url.pathname === '/api/defense/drill' && method === 'POST') {
        const body = await readJson(req);
        sendJson(res, 202, service.defenseDrill(body.mode));
        return;
      }
      if (url.pathname === '/api/defense/stop' && method === 'POST') {
        sendJson(res, 200, service.stopDefense());
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        fail(res, 404, 'Unknown API route.');
        return;
      }
      if (method !== 'GET' && method !== 'HEAD') {
        fail(res, 405, 'Method not allowed.');
        return;
      }
      serveStatic(req, res, distDir);
    } catch (error) {
      const status = Number(error?.status) || 500;
      if (status >= 500) console.error('[beacon]', error);
      fail(res, status, error?.message || 'Unexpected server error.');
    }
  });
  return { server, service };
}
