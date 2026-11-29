import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../src/db/database';
import { vault } from '../../src/crypto/vault';
import { memoryRepo } from '../../src/db/memoryRepo';
import { RelationshipStore } from '../../src/trails/relationshipStore';
import { generateRecoveryPhrase } from '../../src/crypto/recovery';

describe('Integration: Encrypted Memory Lifecycle & Cascade Protocol', () => {
  beforeEach(async () => {
    await db.encryptedMemories.clear();
    await db.relationships.clear();
    await db.vaultMeta.clear();

    const phrase = generateRecoveryPhrase();
    const meta = await vault.initializeVault('IntegrationTestPass123!', phrase);
    await db.vaultMeta.put(meta);
  });

  it('performs complete lifecycle: create, update versioning, relationship edge cascade on deletion', async () => {
    // 1. Create Memory A
    const memA = await memoryRepo.createMemory(
      'Thought Alpha: Offline Persistence',
      'All user thoughts must be stored in encrypted IndexedDB.',
      ['offline', 'security']
    );
    expect(memA.id).toBeDefined();
    expect(memA.version).toBe(1);

    // 2. Create Memory B
    const memB = await memoryRepo.createMemory(
      'Thought Beta: Inverted Index',
      'Plaintext inverted search index exists purely in RAM while unlocked.',
      ['search', 'architecture']
    );

    // 3. Connect them via Relationship edge
    const rel = await RelationshipStore.createRelationship(
      memA.id,
      memB.id,
      'RELATED_TO',
      'USER_CONFIRMED',
      'Memory persistence directly feeds the in-memory inverted index.'
    );
    expect(rel.id).toBeDefined();

    const relsBefore = await RelationshipStore.getRelationshipsForMemory(memA.id);
    expect(relsBefore.length).toBe(1);

    // 4. Update Memory A (creating version 2)
    const updatedA = await memoryRepo.updateMemory(
      memA.id,
      'Thought Alpha: Offline Persistence V2',
      'All user thoughts must be stored in encrypted IndexedDB using AES-256-GCM.'
    );
    expect(updatedA.version).toBe(2);
    expect(updatedA.history?.length).toBe(2);
    expect(updatedA.history?.[0].version).toBe(1);

    // 5. Delete Memory A -> Ensure transactional cascade clears relationship edge
    await memoryRepo.deleteMemory(memA.id);

    const memAfterDelete = await memoryRepo.getDecryptedById(memA.id);
    expect(memAfterDelete).toBeNull();

    // Verify relationship referencing deleted memory is completely purged
    const relsAfter = await RelationshipStore.getRelationshipsForMemory(memB.id);
    expect(relsAfter.length).toBe(0);
  });

  it('keeps web source, exact excerpt, reason, and local summary inside encrypted memory data', async () => {
    const capture = {
      type: 'webpage' as const,
      sourceTitle: 'Research note source',
      sourceUrl: 'https://example.com/article',
      excerpt: 'A selected sentence that can be checked against its original source.',
      capturedAt: 1760000000000,
      reason: 'This explains a concept in my project.',
      captureSignal: 'highlighted_selection' as const,
      localSummary: 'The passage explains a project concept.',
    };
    const memory = await memoryRepo.createMemory('Research excerpt', capture.excerpt, ['research'], false, capture);
    const restored = await memoryRepo.getDecryptedById(memory.id);
    expect(restored?.capture).toEqual(capture);
    expect(restored?.content).toBe(capture.excerpt);
  });
});
