import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const children = [];
let stopping = false;

function start(label, args, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`[dev] ${label} exited (${signal || code}). Stopping the other process.`);
    stop(code ?? 1);
  });
  child.on('error', (error) => {
    console.error(`[dev] ${label} failed to start:`, error);
    stop(1);
  });
  children.push({ label, child });
  return child;
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const { child } of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => {
    for (const { child } of children) {
      if (!child.killed) child.kill('SIGKILL');
    }
    process.exit(code);
  }, 700).unref();
}

start('clinic connector', ['server/index.mjs']);
start('vite', ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0', '--port', '3000']);

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
