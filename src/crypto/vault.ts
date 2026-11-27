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
  public async importFullEncryptedBackup(backup: FullEncryptedBackup): Promise<void> {
    if (backup.formatVersion !== 4) {
      throw new Error(`Unsupported backup format version: ${backup.formatVersion}`);
    }

    const recordData = JSON.stringify(backup.records) + JSON.stringify(backup.relationships);
    const computedDigest = await sha256(recordData);
    if (computedDigest !== backup.backupDigest) {
      throw new Error('Backup integrity verification failed: Digest mismatch.');
    }

    await db.transaction('rw', db.vaultMeta, db.encryptedMemories, db.relationships, async () => {
      await db.vaultMeta.put(backup.vaultMeta);
      await db.encryptedMemories.clear();
      await db.relationships.clear();
      await db.encryptedMemories.bulkPut(backup.records);
      await db.relationships.bulkPut(backup.relationships);
    });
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
