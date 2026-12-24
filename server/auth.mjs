import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SCRYPT_KEYLEN = 64;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 10 * 60_000;
const LOCKOUT_MS = 5 * 60_000;
export const PASSCODE_MIN_LENGTH = 12;
export const SESSION_TTL_MS = 8 * 60 * 60_000;
export const IDLE_TTL_MS = 30 * 60_000;

const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomPasscode() {
  const bytes = randomBytes(20);
  let raw = '';
  for (let i = 0; i < 20; i += 1) raw += PASSCODE_ALPHABET[bytes[i] % PASSCODE_ALPHABET.length];
  return [0, 5, 10, 15].map((start) => raw.slice(start, start + 5)).join('-');
}

function hashPasscode(passcode, salt) {
  return scryptSync(passcode.normalize('NFKC'), salt, SCRYPT_KEYLEN);
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Passcode gate for the clinic connector.
 *
 * The passcode comes from BEACON_ADMIN_PASSCODE. When that variable is unset,
 * a random passcode is generated on first run, printed once by server/index.mjs
 * and stored only as a scrypt hash in the data directory. Sessions live in
 * memory, expire after 8 hours and lock after 30 minutes idle. Failed logins
 * are limited to five attempts per ten minutes, followed by a five-minute lock.
 */
export class ConnectorAuth {
  constructor({
    dataDir,
    adminPasscode,
    sessionTtlMs = SESSION_TTL_MS,
    idleTtlMs = IDLE_TTL_MS,
  } = {}) {
    if (!dataDir) throw new Error('A data directory is required for connector auth.');
    this.file = path.join(dataDir, 'auth.json');
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    this.sessions = new Map();
    this.failures = [];
    this.lockedUntil = 0;
    this.sessionTtlMs = sessionTtlMs;
    this.idleTtlMs = idleTtlMs;
    this.bootstrapPasscode = null;

    const configured = typeof adminPasscode === 'string' && adminPasscode.length > 0 ? adminPasscode : null;
    if (configured) {
      if (configured.length < PASSCODE_MIN_LENGTH) {
        throw new Error(
          `The connector admin passcode must be at least ${PASSCODE_MIN_LENGTH} characters.`,
        );
      }
      this.salt = randomBytes(16);
      this.hash = hashPasscode(configured, this.salt);
      this.source = 'environment';
      return;
    }

    const stored = this.#load();
    if (stored) {
      this.salt = Buffer.from(stored.salt, 'base64');
      this.hash = Buffer.from(stored.hash, 'base64');
      this.source = 'stored';
      return;
    }

    const generated = randomPasscode();
    this.salt = randomBytes(16);
    this.hash = hashPasscode(generated, this.salt);
    this.source = 'generated';
    this.bootstrapPasscode = generated;
    this.#save();
  }

  #load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (
        parsed &&
        parsed.version === 1 &&
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string'
      ) {
        return parsed;
      }
    } catch {
      /* missing or unreadable file — first run */
    }
    return null;
  }

  #save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify(
        {
          version: 1,
          algorithm: 'scrypt',
          salt: this.salt.toString('base64'),
          hash: this.hash.toString('base64'),
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    fs.renameSync(tmp, this.file);
  }

  #retryAfter(now) {
    this.failures = this.failures.filter((at) => now - at < FAILURE_WINDOW_MS);
    if (this.lockedUntil > now) return Math.ceil((this.lockedUntil - now) / 1000);
    if (this.lockedUntil !== 0) this.lockedUntil = 0;
    return 0;
  }

  verifyPasscode(passcode) {
    const now = Date.now();
    const wait = this.#retryAfter(now);
    if (wait > 0) return { ok: false, retryAfter: wait };

    const candidate = typeof passcode === 'string' ? passcode : '';
    const candidateHash = hashPasscode(candidate, this.salt);
    const matches = timingSafeEqual(candidateHash, this.hash);
    if (candidate.length === 0 || !matches) {
      this.failures.push(now);
      if (this.failures.length >= MAX_FAILURES) {
        this.lockedUntil = now + LOCKOUT_MS;
        this.failures = [];
        return { ok: false, retryAfter: Math.ceil(LOCKOUT_MS / 1000) };
      }
      return { ok: false, retryAfter: 0 };
    }

    this.failures = [];
    this.lockedUntil = 0;
    return { ok: true };
  }

  login(passcode) {
    const result = this.verifyPasscode(passcode);
    if (!result.ok) {
      const limited = result.retryAfter > 0;
      const error = new Error(
        limited ? 'Too many attempts. Wait five minutes and try again.' : 'Incorrect passcode.',
      );
      error.status = limited ? 429 : 401;
      if (limited) error.retryAfter = result.retryAfter;
      throw error;
    }

    const now = Date.now();
    this.#prune(now);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = now + this.sessionTtlMs;
    this.sessions.set(tokenHash(token), { expiresAt, lastSeenAt: now });
    return { token, expiresAt: new Date(expiresAt).toISOString() };
  }

  validate(token) {
    if (typeof token !== 'string' || token.length < 20) return false;
    const key = tokenHash(token);
    const session = this.sessions.get(key);
    if (!session) return false;
    const now = Date.now();
    if (now >= session.expiresAt || now - session.lastSeenAt > this.idleTtlMs) {
      this.sessions.delete(key);
      return false;
    }
    session.lastSeenAt = now;
    return true;
  }

  logout(token) {
    if (typeof token !== 'string' || !token) return;
    this.sessions.delete(tokenHash(token));
  }

  #prune(now) {
    for (const [key, session] of this.sessions) {
      if (now >= session.expiresAt || now - session.lastSeenAt > this.idleTtlMs) {
        this.sessions.delete(key);
      }
    }
  }
}
