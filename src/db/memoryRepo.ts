import { db } from './database';
import { vault } from '../crypto/vault';
import type { CaptureProvenance, Memory, EncryptedRecord, MemoryVersion } from '../types';
import { hasSensitiveIndicators } from '../ai/privacyRouter';

export class MemoryRepository {
  /**
   * Saves a new memory encrypted into Dexie.
   */
  public async createMemory(
    title: string,
    content: string,
    tags: string[] = [],
    localOnly = false,
    capture?: CaptureProvenance,
  ): Promise<Memory> {
    const now = Date.now();
    const id = 'mem_' + Math.random().toString(36).substring(2, 11) + '_' + now;

    const initialVersion: MemoryVersion = {
      version: 1,
      title: title.trim(),
      content: content.trim(),
      timestamp: now,
    };

    const memory: Memory = {
      id,
      title: title.trim(),
      content: content.trim(),
      tags: tags.map(t => t.trim().toLowerCase()).filter(Boolean),
      createdAt: now,
      updatedAt: now,
      isArchived: false,
      version: 1,
      history: [initialVersion],
      capture: capture || {
        type: 'manual',
        capturedAt: now,
        reason: 'Saved directly by you in MindVault.',
        captureSignal: 'manual',
      },
      localOnly: localOnly || hasSensitiveIndicators(`${title}\n${content}\n${capture?.sourceUrl || ''}\n${capture?.reason || ''}`),
    };

    const encrypted = await vault.encryptMemory(memory);
    await db.encryptedMemories.put(encrypted);
    return memory;
  }

  /**
   * Updates an existing memory, preserving immutable version history.
   */
  public async updateMemory(
    id: string,
    title: string,
    content: string,
    tags?: string[]
  ): Promise<Memory> {
    const existingEncrypted = await db.encryptedMemories.get(id);
    if (!existingEncrypted) {
      throw new Error(`Memory ${id} not found.`);
    }

    const current = await vault.decryptMemory(existingEncrypted);
    const now = Date.now();
    const newVersion = current.version + 1;

    const history = current.history ? [...current.history] : [];
    history.push({
      version: newVersion,
      title: title.trim(),
      content: content.trim(),
      timestamp: now,
    });

    const updated: Memory = {
      ...current,
      title: title.trim(),
      content: content.trim(),
      tags: tags ? tags.map(t => t.trim().toLowerCase()).filter(Boolean) : current.tags,
      updatedAt: now,
      version: newVersion,
      history,
    };

    const encrypted = await vault.encryptMemory(updated);
    await db.encryptedMemories.put(encrypted);
    return updated;
  }

  /**
   * Transactionally deletes a memory and its associated graph relationships.
   */
  public async deleteMemory(id: string): Promise<void> {
    await db.transaction('rw', db.encryptedMemories, db.relationships, async () => {
      await db.encryptedMemories.delete(id);
      // Remove all relationships touching this memory
      const relsToDelete = await db.relationships
        .filter(r => r.sourceMemoryId === id || r.targetMemoryId === id)
        .toArray();
      await db.relationships.bulkDelete(relsToDelete.map(r => r.id));
    });
  }

  /**
   * Sets archive status.
   */
  public async setArchived(id: string, isArchived: boolean): Promise<Memory> {
    const existing = await db.encryptedMemories.get(id);
    if (!existing) {
      throw new Error(`Memory ${id} not found`);
    }
    const memory = await vault.decryptMemory(existing);
    memory.isArchived = isArchived;
    memory.updatedAt = Date.now();

    const encrypted = await vault.encryptMemory(memory);
    await db.encryptedMemories.put(encrypted);
    return memory;
  }

  /**
   * Fetches and decrypts all memories.
   */
  public async getAllDecrypted(): Promise<Memory[]> {
    if (!vault.isUnlocked()) {
      return [];
    }
    const encryptedList = await db.encryptedMemories.toArray();
    const decryptedList: Memory[] = [];

    for (const enc of encryptedList) {
      try {
        const mem = await vault.decryptMemory(enc);
        decryptedList.push(mem);
      } catch (err) {
        console.error(`Failed to decrypt memory ${enc.id}`, err);
      }
    }

    return decryptedList.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * Fetches and decrypts a specific memory by ID.
   */
  public async getDecryptedById(id: string): Promise<Memory | null> {
    if (!vault.isUnlocked()) return null;
    const enc = await db.encryptedMemories.get(id);
    if (!enc) return null;
    return await vault.decryptMemory(enc);
  }
}

export const memoryRepo = new MemoryRepository();
