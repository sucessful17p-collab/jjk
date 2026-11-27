import { db } from '../db/database';
import { vault } from '../crypto/vault';
import { searchIndex } from '../search/indexer';
import { STUDYFLOW_MEMORIES, STUDYFLOW_RELATIONSHIPS } from './studyflowDataset';
import type { Memory } from '../types';

export class DemoRunner {
  /**
   * Resets and deterministically seeds the STUDYFLOW demo collection into the encrypted vault.
   */
  public static async resetAndSeedStudyflow(onProgress?: (step: string) => void): Promise<void> {
    if (!vault.isUnlocked()) {
      throw new Error('Vault must be unlocked to seed demonstration memories.');
    }

    onProgress?.('Purging previous demonstration records...');
    await db.transaction('rw', db.encryptedMemories, db.relationships, async () => {
      // Clear demo memories
      const existing = await db.encryptedMemories.toArray();
      const demoIds = existing.filter(e => e.id.startsWith('studyflow_')).map(e => e.id);
      await db.encryptedMemories.bulkDelete(demoIds);

      // Clear demo relationships
      const existingRels = await db.relationships.toArray();
      const demoRelIds = existingRels.filter(r => r.id.includes('studyflow_')).map(r => r.id);
      await db.relationships.bulkDelete(demoRelIds);
    });

    onProgress?.('Encrypting and saving 10 StudyFlow memories...');
    const decryptedMemories: Memory[] = [];

    for (const raw of STUDYFLOW_MEMORIES) {
      const mem: Memory = {
        ...raw,
        version: 1,
        history: [{
          version: 1,
          title: raw.title,
          content: raw.content,
          timestamp: raw.createdAt,
        }]
      };

      const encrypted = await vault.encryptMemory(mem);
      await db.encryptedMemories.put(encrypted);
      decryptedMemories.push(mem);
    }

    onProgress?.('Persisting verified relationship edges...');
    for (const rel of STUDYFLOW_RELATIONSHIPS) {
      await db.relationships.put({
        ...rel,
        createdAt: Date.now(),
      });
    }

    onProgress?.('Rebuilding in-memory full-text search index...');
    searchIndex.rebuild(decryptedMemories);

    onProgress?.('StudyFlow demonstration suite successfully primed.');
  }
}
