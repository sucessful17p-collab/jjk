import { describe, it, expect, beforeEach } from 'vitest';
import { VaultManager } from '../../src/crypto/vault';
import { deriveKeyEncryptionKey } from '../../src/crypto/kdf';
import { sha256 } from '../../src/crypto/hashing';
import { generateRecoveryPhrase, verifyRecoveryPhrase } from '../../src/crypto/recovery';
import type { Memory } from '../../src/types';

describe('Cryptographic Engine & Vault Invariants', () => {
  let vaultMgr: VaultManager;

  beforeEach(() => {
    vaultMgr = new VaultManager();
  });

  it('generates deterministic SHA-256 hashes', async () => {
    const text = 'Zero-Knowledge Offline Privacy Mandate';
    const hash1 = await sha256(text);
    const hash2 = await sha256(text);
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBe(64);
  });

  it('generates and verifies 12-word recovery mnemonic', async () => {
    const phrase = generateRecoveryPhrase();
    const words = phrase.split(' ');
    expect(words.length).toBe(12);

    const hash = await sha256(phrase.trim().toLowerCase());
    const isValid = await verifyRecoveryPhrase(phrase, hash);
    expect(isValid).toBe(true);

    const isInvalid = await verifyRecoveryPhrase('wrong phrase words that do not match', hash);
    expect(isInvalid).toBe(false);
  });

  it('initializes vault, encrypts memory with AES-256-GCM, and decrypts successfully', async () => {
    const recoveryPhrase = generateRecoveryPhrase();
    const metadata = await vaultMgr.initializeVault('CorrectMasterPassword123!', recoveryPhrase);

    expect(metadata.id).toBe('vault-primary');
    expect(metadata.salt).toBeDefined();
    expect(metadata.wrappedKey).toBeDefined();
    expect(vaultMgr.isUnlocked()).toBe(true);

    const testMemory: Memory = {
      id: 'mem_test_1',
      title: 'Confidential Strategy',
      content: 'Never send raw unencrypted tokens over network transport.',
      tags: ['security', 'architecture'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isArchived: false,
      version: 1,
    };

    // Encrypt record
    const encrypted = await vaultMgr.encryptMemory(testMemory);
    expect(encrypted.ciphertext).toBeDefined();
    expect(encrypted.iv).toBeDefined();
    expect(encrypted.authTag).toBeDefined();

    // Verify plaintext is not stored in ciphertext
    expect(encrypted.ciphertext).not.toContain('Confidential');
    expect(encrypted.ciphertext).not.toContain('unencrypted');

    // Decrypt record
    const decrypted = await vaultMgr.decryptMemory(encrypted);
    expect(decrypted.id).toBe(testMemory.id);
    expect(decrypted.title).toBe(testMemory.title);
    expect(decrypted.content).toBe(testMemory.content);
  });

  it('rejects unlocking with an incorrect password', async () => {
    const recoveryPhrase = generateRecoveryPhrase();
    const metadata = await vaultMgr.initializeVault('CorrectMasterPassword123!', recoveryPhrase);
    vaultMgr.lock();
    expect(vaultMgr.isUnlocked()).toBe(false);

    const success = await vaultMgr.unlockVault('WrongPasswordAttempt', metadata);
    expect(success).toBe(false);
    expect(vaultMgr.isUnlocked()).toBe(false);
  });

  it('locks vault and prevents encryption or decryption while locked', async () => {
    const recoveryPhrase = generateRecoveryPhrase();
    const metadata = await vaultMgr.initializeVault('CorrectMasterPassword123!', recoveryPhrase);

    const testMemory: Memory = {
      id: 'mem_test_2',
      title: 'Title',
      content: 'Content',
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isArchived: false,
      version: 1,
    };

    const encrypted = await vaultMgr.encryptMemory(testMemory);

    // Lock vault
    vaultMgr.lock();
    expect(vaultMgr.isUnlocked()).toBe(false);

    // Attempting to encrypt should throw
    await expect(vaultMgr.encryptMemory(testMemory)).rejects.toThrow(/Vault is locked/);

    // Attempting to decrypt should throw
    await expect(vaultMgr.decryptMemory(encrypted)).rejects.toThrow(/Vault is locked/);
  });

  it('exports and verifies full encrypted vault backup with SHA-256 integrity digest', async () => {
    const recoveryPhrase = generateRecoveryPhrase();
    const meta = await vaultMgr.initializeVault('CorrectMasterPassword123!', recoveryPhrase);

    const { db } = await import('../../src/db/database');
    await db.vaultMeta.put(meta);

    const testMem: Memory = {
      id: 'mem_backup_test',
      title: 'Backup Topic',
      content: 'Important persistence information',
      tags: ['backup'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isArchived: false,
      version: 1,
    };

    const enc = await vaultMgr.encryptMemory(testMem);
    await db.encryptedMemories.put(enc);

    const backup = await vaultMgr.exportFullEncryptedBackup();
    expect(backup.formatVersion).toBe(4);
    expect(backup.records.length).toBeGreaterThanOrEqual(1);
    expect(backup.backupDigest).toBeDefined();
    expect(backup.backupDigest.length).toBe(64);

    // Corrupting backup digest should fail import
    const corruptBackup = { ...backup, backupDigest: 'a'.repeat(64) };
    await expect(vaultMgr.importFullEncryptedBackup(corruptBackup)).rejects.toThrow(/integrity verification failed/);

    // Even a correctly re-digested JSON file must pass structural validation before writes.
    const malformedRecords = [{ ...enc, iv: 'not-base64' }];
    const malformedBackup = {
      ...backup,
      records: malformedRecords,
      backupDigest: await sha256(JSON.stringify(malformedRecords) + JSON.stringify(backup.relationships)),
    };
    const beforeImport = await db.encryptedMemories.toArray();
    await expect(vaultMgr.importFullEncryptedBackup(malformedBackup)).rejects.toThrow(/invalid encrypted memory record/i);
    expect(await db.encryptedMemories.toArray()).toEqual(beforeImport);

    // Valid import should succeed
    await expect(vaultMgr.importFullEncryptedBackup(backup)).resolves.toBeUndefined();
    expect(vaultMgr.isUnlocked()).toBe(false);
    expect(await db.encryptedMemories.get(testMem.id)).toBeDefined();
  });
});
