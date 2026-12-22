import path from 'node:path';
import { createClinicServer } from './server.mjs';

const port = Number(process.env.PORT || process.env.BEACON_API_PORT || 8787);
const host = process.env.HOST || '127.0.0.1';
const dataDir = path.resolve(process.env.BEACON_DATA_DIR || '.data');

const { server, service } = createClinicServer({
  dataDir,
  delayMs: process.env.BEACON_PLAYBOOK_DELAY_MS ?? 520,
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`[beacon] port ${port} is already in use.`);
  } else {
    console.error('[beacon] server error:', error);
  }
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  console.log(`[beacon] clinic connector on http://${host}:${port}`);
  console.log(`[beacon] data: ${dataDir} · vault sealed: ${service.vault.size} credential(s)`);
  console.log('[beacon] demo tenant only — no real clinic system is contacted.');
  if (!loopback) {
    console.warn(
      '[beacon] WARNING: this API is bound beyond loopback. Put it behind authenticated TLS before exposing it.',
    );
  }
});

function shutdown(signal) {
  console.log(`[beacon] ${signal}; closing.`);
  server.close(() => process.exit(0));
  setTimeout(() => {
    server.closeAllConnections?.();
    process.exit(0);
  }, 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
