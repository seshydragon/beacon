import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const VERSION = 1;
const AAD_PREFIX = 'beacon.vault.v1';

/**
 * Small encrypted-at-rest store for connector credentials.
 *
 * The key never leaves this process and is never returned by the API. If
 * BEACON_VAULT_KEY is set it must be 32 bytes, base64 encoded. Otherwise a key
 * is generated once into the data directory with owner-only permissions.
 */
export class Vault {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'secrets.enc.json');
    this.keyFile = path.join(dataDir, 'vault.key');
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    this.key = this.#loadKey();
    this.records = this.#loadRecords();
  }

  #loadKey() {
    const configured = process.env.BEACON_VAULT_KEY;
    if (configured) {
      const key = Buffer.from(configured, 'base64');
      if (key.length !== 32) {
        throw new Error('BEACON_VAULT_KEY must be 32 bytes, base64 encoded.');
      }
      return key;
    }
    if (fs.existsSync(this.keyFile)) {
      const key = Buffer.from(fs.readFileSync(this.keyFile, 'utf8').trim(), 'base64');
      if (key.length !== 32) throw new Error('The local vault key is corrupt.');
      return key;
    }
    const key = randomBytes(32);
    fs.writeFileSync(this.keyFile, `${key.toString('base64')}\n`, { mode: 0o600 });
    return key;
  }

  #loadRecords() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return parsed && typeof parsed === 'object' && parsed.records ? parsed.records : {};
    } catch {
      return {};
    }
  }

  #save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({ version: VERSION, records: this.records }, null, 2),
      { mode: 0o600 },
    );
    fs.renameSync(tmp, this.file);
  }

  /**
   * Seal a JSON-serialisable credential object under a connector id.
   * Returns metadata only; plaintext is never exposed.
   */
  put(id, provider, fields) {
    if (!id || !/^[a-z0-9-]{2,40}$/.test(id)) throw new Error('Invalid connector id.');
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
      throw new Error('Credential fields must be an object.');
    }
    const plaintext = JSON.stringify(fields);
    if (Buffer.byteLength(plaintext) > 16 * 1024) {
      throw new Error('Credential payload is too large.');
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(`${AAD_PREFIX}:${id}:${provider}`));
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const fingerprint = createHash('sha256')
      .update(`${id}:${provider}:${plaintext}`)
      .digest('hex')
      .slice(0, 12);
    const updatedAt = new Date().toISOString();
    this.records[id] = {
      provider,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: data.toString('base64'),
      fingerprint,
      updatedAt,
    };
    this.#save();
    return { id, provider, fingerprint, updatedAt };
  }

  get(id) {
    const record = this.records[id];
    if (!record) return null;
    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key,
        Buffer.from(record.iv, 'base64'),
      );
      decipher.setAAD(Buffer.from(`${AAD_PREFIX}:${id}:${record.provider}`));
      decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(record.data, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      return JSON.parse(plaintext);
    } catch {
      throw new Error(`Credential for ${id} could not be decrypted.`);
    }
  }

  metadata(id) {
    const record = this.records[id];
    if (!record) return null;
    return {
      id,
      provider: record.provider,
      fingerprint: record.fingerprint,
      updatedAt: record.updatedAt,
    };
  }

  list() {
    return Object.keys(this.records).map((id) => this.metadata(id));
  }

  delete(id) {
    if (!this.records[id]) return false;
    delete this.records[id];
    this.#save();
    return true;
  }

  get size() {
    return Object.keys(this.records).length;
  }
}
