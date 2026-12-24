import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClinicService } from './clinic.mjs';
import { ConnectorAuth } from './auth.mjs';
import { CONTENT_SECURITY_POLICY } from './csp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SESSION_COOKIE = 'beacon_admin';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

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
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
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

/* ----------------------------- source validation ---------------------------- */

function normalizeHostname(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim().toLowerCase();
  if (!raw || raw.length > 255) return null;
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    if (end === -1) return null;
    const inside = raw.slice(1, end);
    const rest = raw.slice(end + 1);
    if (rest && !/^:\d{1,5}$/.test(rest)) return null;
    if (!/^[0-9a-f:.]+$/.test(inside)) return null;
    return inside || null;
  }
  const match = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/.exec(raw);
  if (!match) return null;
  const hostname = match[1];
  if (hostname.startsWith('.') || hostname.includes('..')) return null;
  return hostname;
}

function parseOrigin(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > 300) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.origin !== raw) return null;
    return parsed;
  } catch {
    return null;
  }
}

function splitList(value) {
  if (Array.isArray(value)) return value.flatMap((entry) => splitList(entry));
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = Object.create(null);
  if (typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      /* ignore malformed cookie values */
    }
  }
  return out;
}

function sessionCookie(req, token, maxAgeSeconds) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (maxAgeSeconds === 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  const forwarded = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwarded === 'https' || req.socket.encrypted) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Host allowlist plus Origin checks.
 *
 * Host is checked on every request so a DNS-rebinding page cannot talk to the
 * loopback connector through a foreign hostname. API requests must also prove
 * their origin: a browser Origin must be allowlisted, and every mutation must
 * carry one. SameSite=Strict on the session cookie backs this up.
 */
function createSourceGuard({ host, allowedHosts, allowedOrigins }) {
  const allowed = new Set(LOOPBACK_HOSTS);
  for (const entry of [...splitList(allowedHosts), ...splitList(process.env.BEACON_ALLOWED_HOSTS)]) {
    const normalized = normalizeHostname(entry);
    if (normalized) allowed.add(normalized);
  }
  const bindHost = normalizeHostname(host);
  if (bindHost && bindHost !== '0.0.0.0' && bindHost !== '::' && bindHost !== '*') {
    allowed.add(bindHost);
  }
  const explicitOrigins = new Set();
  for (const entry of [...splitList(allowedOrigins), ...splitList(process.env.BEACON_ALLOWED_ORIGINS)]) {
    const parsed = parseOrigin(entry);
    if (parsed) explicitOrigins.add(parsed.origin);
  }

  return function check(req, { api }) {
    const hostname = normalizeHostname(req.headers.host);
    if (!hostname || !allowed.has(hostname)) {
      return { ok: false, status: 403, error: 'Host not allowed.' };
    }
    if (!api) return { ok: true };

    const site = req.headers['sec-fetch-site'];
    if (typeof site === 'string' && site.toLowerCase() === 'cross-site') {
      return { ok: false, status: 403, error: 'Origin not allowed.' };
    }

    const method = req.method || 'GET';
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const originHeader = req.headers.origin;
    if (originHeader !== undefined) {
      const raw = Array.isArray(originHeader) ? originHeader[0] : originHeader;
      const parsed = parseOrigin(raw);
      if (!parsed) return { ok: false, status: 403, error: 'Origin not allowed.' };
      const originHost = normalizeHostname(parsed.hostname);
      const accepted =
        explicitOrigins.has(parsed.origin) || (originHost !== null && allowed.has(originHost));
      if (!accepted) return { ok: false, status: 403, error: 'Origin not allowed.' };
    } else if (mutating) {
      return { ok: false, status: 403, error: 'Origin header required.' };
    }
    return { ok: true };
  };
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

function openStream(req, res, service, auth, token) {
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
    if (res.writableEnded) return;
    if (!auth.validate(token)) {
      res.end();
      return;
    }
    res.write(': ping\n\n');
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
  host = process.env.HOST || '127.0.0.1',
  adminPasscode = process.env.BEACON_ADMIN_PASSCODE,
  allowedHosts,
  allowedOrigins,
  sessionTtlMs,
  idleTtlMs,
} = {}) {
  const service = new ClinicService({ dataDir, delayMs: Number(delayMs) });
  const auth = new ConnectorAuth({ dataDir, adminPasscode, sessionTtlMs, idleTtlMs });
  const checkSource = createSourceGuard({ host, allowedHosts, allowedOrigins });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const method = req.method || 'GET';
    const isApi = url.pathname.startsWith('/api/');
    try {
      const guard = checkSource(req, { api: isApi });
      if (!guard.ok) {
        fail(res, guard.status, guard.error);
        return;
      }

      if (isApi) {
        // A cross-site HTML form can POST without a CORS preflight. Requiring
        // JSON forces a preflight for mutations, which this same-origin API
        // refuses, on top of the Host, Origin and session checks.
        if (method === 'POST') {
          const type = String(req.headers['content-type'] || '').toLowerCase();
          if (!type.startsWith('application/json')) {
            fail(res, 415, 'Clinic mutations require Content-Type: application/json.');
            return;
          }
        }

        const token = parseCookies(req)[SESSION_COOKIE];

        if (url.pathname === '/api/health' && method === 'GET') {
          sendJson(res, 200, {
            ok: true,
            service: 'beacon-clinic-link',
            mode: 'demo',
            connectors: 6,
            authRequired: true,
            time: new Date().toISOString(),
          });
          return;
        }
        if (url.pathname === '/api/auth/session' && method === 'GET') {
          sendJson(res, 200, { authenticated: auth.validate(token) });
          return;
        }
        if (url.pathname === '/api/auth/login' && method === 'POST') {
          const body = await readJson(req);
          const session = auth.login(body.passcode);
          res.setHeader(
            'Set-Cookie',
            sessionCookie(req, session.token, Math.floor(auth.sessionTtlMs / 1000)),
          );
          sendJson(res, 200, { authenticated: true, expiresAt: session.expiresAt });
          return;
        }
        if (url.pathname === '/api/auth/logout' && method === 'POST') {
          auth.logout(token);
          res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
          sendJson(res, 200, { authenticated: false });
          return;
        }

        if (!auth.validate(token)) {
          fail(res, 401, 'Sign in to the clinic connector.');
          return;
        }

        if (url.pathname === '/api/clinic' && method === 'GET') {
          sendJson(res, 200, service.getState());
          return;
        }
        if (url.pathname === '/api/stream' && method === 'GET') {
          openStream(req, res, service, auth, token);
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
      if (error?.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
      const message =
        status >= 500 ? 'Unexpected server error.' : error?.message || 'Request failed.';
      fail(res, status, message);
    }
  });
  return { server, service, auth };
}
