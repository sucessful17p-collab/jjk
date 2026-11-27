import { deriveKeyEncryptionKey, DEFAULT_ARGON2_PARAMS } from './kdf';
import { sha256 } from './hashing';
import { db } from '../db/database';
import type { VaultMetadata, EncryptedRecord, Memory, MemoryRelationship } from '../types';

export interface FullEncryptedBackup {
  formatVersion: 4;
  vaultId: string;
  exportedAt: number;
  vaultMeta: VaultMetadata;
  records: EncryptedRecord[];
  relationships: MemoryRelationship[];
  backupDigest: string; // SHA-256 of canonical records
}

const MAX_BACKUP_RECORDS = 10_000;
const MAX_BACKUP_RELATIONSHIPS = 50_000;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBase64(value: unknown, expectedBytes?: number): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    return false;
  }
  try {
    const decoded = base64ToBuffer(value);
    return expectedBytes === undefined || decoded.length === expectedBytes;
  } catch {
    return false;
  }
}

function isEncryptedRecord(value: unknown): value is EncryptedRecord {
  if (!isObject(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 200 &&
    typeof value.ciphertext === 'string' && value.ciphertext.length > 0 && isBase64(value.ciphertext) &&
    isBase64(value.iv, 12) && isBase64(value.authTag, 16) &&
    Number.isFinite(value.createdAt) && Number.isFinite(value.updatedAt) &&
    typeof value.isArchived === 'boolean' && Number.isInteger(value.version) && Number(value.version) > 0;
}

function isVaultMetadata(value: unknown): value is VaultMetadata {
  if (!isObject(value)) return false;
  return value.id === 'vault-primary' &&
    (value.kdfAlgorithm === 'Argon2id' || value.kdfAlgorithm === 'PBKDF2') &&
    isBase64(value.salt, 16) && isBase64(value.wrappedKey, 48) && isBase64(value.wrapIv, 12) &&
    Number.isInteger(value.iterations) && Number(value.iterations) >= 1 && Number(value.iterations) <= 20 &&
    Number.isInteger(value.memoryCost) && Number(value.memoryCost) >= 1 && Number(value.memoryCost) <= 1_048_576 &&
    Number.isInteger(value.parallelism) && Number(value.parallelism) >= 1 && Number(value.parallelism) <= 16 &&
    typeof value.recoveryHash === 'string' && /^[a-f0-9]{64}$/i.test(value.recoveryHash) &&
    Number.isFinite(value.createdAt);
}

function isRelationship(value: unknown): value is MemoryRelationship {
  if (!isObject(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 300 &&
    typeof value.sourceMemoryId === 'string' && typeof value.targetMemoryId === 'string' &&
    value.sourceMemoryId !== value.targetMemoryId &&
    (value.type === 'RELATED_TO' || value.type === 'DERIVED_FROM' || value.type === 'CONTRADICTS') &&
    (value.provenance === 'USER_CONFIRMED' || value.provenance === 'AI_SUGGESTED') &&
    (value.rationale === undefined || (typeof value.rationale === 'string' && value.rationale.length <= 10_000)) &&
    Number.isFinite(value.createdAt);
}

export class VaultManager {
  private activeDek: CryptoKey | null = null;
  private autoLockTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimeoutMs: number = 15 * 60 * 1000; // 15 mins default
  private onLockCallbacks: Set<() => void> = new Set();

  public isUnlocked(): boolean {
    return this.activeDek !== null;
  }

  public registerLockListener(cb: () => void): () => void {
    this.onLockCallbacks.add(cb);
    return () => this.onLockCallbacks.delete(cb);
  }

  public resetIdleTimer(): void {
    if (this.autoLockTimer) {
      clearTimeout(this.autoLockTimer);
    }
    if (this.activeDek) {
      this.autoLockTimer = setTimeout(() => {
        this.lock();
      }, this.idleTimeoutMs);
    }
  }

  public lock(): void {
    this.activeDek = null;
    if (this.autoLockTimer) {
      clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    this.onLockCallbacks.forEach(cb => {
      try {
        cb();
      } catch (e) {
        console.error('Error in lock callback', e);
      }
    });
  }

  /**
   * Initializes a new vault: generates random DEK, wraps it with user passphrase,
   * stores vault metadata.
   */
  public async initializeVault(
    passphrase: string,
    recoveryPhrase: string
  ): Promise<VaultMetadata> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const { rawKey: rawKek, algorithm } = await deriveKeyEncryptionKey(
      passphrase,
      salt,
      DEFAULT_ARGON2_PARAMS
    );

    // Generate random 256-bit DEK
    const rawDek = crypto.getRandomValues(new Uint8Array(32));

    // Import KEK for wrapping DEK
    const kek = await crypto.subtle.importKey(
      'raw',
      rawKek as BufferSource,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    // Wrap DEK using AES-GCM with a unique 96-bit IV
    const wrapIv = crypto.getRandomValues(new Uint8Array(12));
    const wrappedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: wrapIv as BufferSource },
      kek,
      rawDek as BufferSource
    );

    // Import DEK into non-extractable session key
    this.activeDek = await crypto.subtle.importKey(
      'raw',
      rawDek as BufferSource,
      { name: 'AES-GCM' },
      false, // non-extractable
      ['encrypt', 'decrypt']
    );

    // Zero out raw keys in memory buffers
    rawKek.fill(0);
    rawDek.fill(0);

    const recoveryHash = await sha256(recoveryPhrase.trim().toLowerCase());

    const metadata: VaultMetadata = {
      id: 'vault-primary',
      kdfAlgorithm: algorithm,
      salt: bufferToBase64(salt),
      wrappedKey: bufferToBase64(new Uint8Array(wrappedBuffer)),
      wrapIv: bufferToBase64(wrapIv),
      iterations: DEFAULT_ARGON2_PARAMS.iterations,
      memoryCost: DEFAULT_ARGON2_PARAMS.memoryCost,
      parallelism: DEFAULT_ARGON2_PARAMS.parallelism,
      recoveryHash,
      createdAt: Date.now(),
    };

    this.resetIdleTimer();
    return metadata;
  }

  /**
   * Unlocks vault using user passphrase and stored metadata.
   */
  public async unlockVault(
    passphrase: string,
    metadata: VaultMetadata
  ): Promise<boolean> {
    try {
      const salt = base64ToBuffer(metadata.salt);
      const { rawKey: rawKek } = await deriveKeyEncryptionKey(
        passphrase,
        salt,
        {
          iterations: metadata.iterations,
          memoryCost: metadata.memoryCost,
          parallelism: metadata.parallelism,
          hashLength: 32,
        }
      );

      const kek = await crypto.subtle.importKey(
        'raw',
        rawKek as BufferSource,
        { name: 'AES-GCM' },
        false,
        ['decrypt']
      );

      const wrapIv = base64ToBuffer(metadata.wrapIv);
      const wrappedKey = base64ToBuffer(metadata.wrappedKey);

      const decryptedDekBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: wrapIv as BufferSource },
        kek,
        wrappedKey as BufferSource
      );

      // Successfully decrypted DEK. Import as non-extractable
      this.activeDek = await crypto.subtle.importKey(
        'raw',
        decryptedDekBuffer,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );

      rawKek.fill(0);
      new Uint8Array(decryptedDekBuffer).fill(0);

      this.resetIdleTimer();
      return true;
    } catch (err) {
      this.lock();
      return false;
    }
  }

  /**
   * Encrypts a memory object into an EncryptedRecord.
   */
  public async encryptMemory(memory: Memory): Promise<EncryptedRecord> {
    if (!this.activeDek) {
      throw new Error('Vault is locked. Cannot encrypt.');
    }

    const plaintext = JSON.stringify(memory);
    const data = new TextEncoder().encode(plaintext);
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      this.activeDek,
      data
    );

    const encryptedArray = new Uint8Array(encryptedBuffer);
    // AES-GCM appends 16-byte authentication tag at the end
    const ciphertext = encryptedArray.slice(0, encryptedArray.length - 16);
    const authTag = encryptedArray.slice(encryptedArray.length - 16);

    this.resetIdleTimer();

    return {
      id: memory.id,
      ciphertext: bufferToBase64(ciphertext),
      iv: bufferToBase64(iv),
      authTag: bufferToBase64(authTag),
      createdAt: memory.createdAt,
      updatedAt: memory.updatedAt,
      isArchived: memory.isArchived,
      version: memory.version,
    };
  }

  /**
   * Decrypts an EncryptedRecord back into a Memory object.
   */
  public async decryptMemory(record: EncryptedRecord): Promise<Memory> {
    if (!this.activeDek) {
      throw new Error('Vault is locked. Cannot decrypt.');
    }

    const ciphertext = base64ToBuffer(record.ciphertext);
    const authTag = base64ToBuffer(record.authTag);
    const iv = base64ToBuffer(record.iv);

    // Recombine ciphertext and auth tag for Web Crypto AES-GCM
    const combined = new Uint8Array(ciphertext.length + authTag.length);
    combined.set(ciphertext, 0);
    combined.set(authTag, ciphertext.length);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      this.activeDek,
      combined as BufferSource
    );

    const plaintext = new TextDecoder().decode(decryptedBuffer);
    this.resetIdleTimer();
    return JSON.parse(plaintext) as Memory;
  }

  /**
   * Generates a complete authenticated, encrypted backup package.
   * All records remain encrypted at rest with the user's master key.
   */
  public async exportFullEncryptedBackup(): Promise<FullEncryptedBackup> {
    const meta = await db.vaultMeta.get('vault-primary');
    if (!meta) {
      throw new Error('No vault metadata found to export.');
    }

    const records = await db.encryptedMemories.toArray();
    const relationships = await db.relationships.toArray();

    const recordData = JSON.stringify(records) + JSON.stringify(relationships);
    const backupDigest = await sha256(recordData);

    return {
      formatVersion: 4,
      vaultId: meta.id,
      exportedAt: Date.now(),
      vaultMeta: meta,
      records,
      relationships,
      backupDigest,
    };
  }

  /**
   * Imports an encrypted backup package, validating format version and integrity digest.
   */
  public async validateFullEncryptedBackup(input: unknown): Promise<FullEncryptedBackup> {
    if (!isObject(input) || input.formatVersion !== 4) {
      throw new Error(`Unsupported or invalid backup format. Expected MindVault backup version 4.`);
    }

    if (input.vaultId !== 'vault-primary' || !isVaultMetadata(input.vaultMeta) ||
        input.vaultId !== input.vaultMeta.id || !Number.isFinite(input.exportedAt) ||
        !Array.isArray(input.records) || input.records.length > MAX_BACKUP_RECORDS ||
        !Array.isArray(input.relationships) || input.relationships.length > MAX_BACKUP_RELATIONSHIPS ||
        typeof input.backupDigest !== 'string' || !/^[a-f0-9]{64}$/i.test(input.backupDigest)) {
      throw new Error('Backup structure is invalid or exceeds the supported item limits.');
    }

    const records = input.records;
    const relationships = input.relationships;
    if (!records.every(isEncryptedRecord)) {
      throw new Error('Backup contains an invalid encrypted memory record.');
    }
    const recordIds = new Set(records.map(record => record.id));
    if (recordIds.size !== records.length) {
      throw new Error('Backup contains duplicate memory IDs.');
    }
    if (!relationships.every(isRelationship)) {
      throw new Error('Backup contains an invalid memory relationship.');
    }
    const relationshipIds = new Set(relationships.map(relationship => relationship.id));
    if (relationshipIds.size !== relationships.length || relationships.some(relationship =>
      !recordIds.has(relationship.sourceMemoryId) || !recordIds.has(relationship.targetMemoryId))) {
      throw new Error('Backup relationships are duplicated or refer to missing memories.');
    }

    const recordData = JSON.stringify(records) + JSON.stringify(relationships);
    const computedDigest = await sha256(recordData);
    if (computedDigest !== input.backupDigest) {
      throw new Error('Backup integrity verification failed: Digest mismatch.');
    }

    return input as unknown as FullEncryptedBackup;
  }

  public async importFullEncryptedBackup(input: unknown): Promise<void> {
    const backup = await this.validateFullEncryptedBackup(input);

    await db.transaction('rw', db.vaultMeta, db.encryptedMemories, db.relationships, async () => {
      await db.vaultMeta.put(backup.vaultMeta);
      await db.encryptedMemories.clear();
      await db.relationships.clear();
      await db.encryptedMemories.bulkPut(backup.records);
      await db.relationships.bulkPut(backup.relationships);
    });
    // The restored vault may use a different DEK. Force a fresh unlock before any decryption.
    this.lock();
  }
}

// Helpers
export function bufferToBase64(buffer: Uint8Array): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const vault = new VaultManager();
