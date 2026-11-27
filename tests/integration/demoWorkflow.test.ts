import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../src/db/database';
import { vault } from '../../src/crypto/vault';
import { memoryRepo } from '../../src/db/memoryRepo';
import { searchIndex } from '../../src/search/indexer';
import { DemoRunner } from '../../src/demo/demoRunner';
import { TrailBuilder } from '../../src/trails/trailBuilder';
import { GemsEngine } from '../../src/gems/gemsEngine';
import { generateRecoveryPhrase } from '../../src/crypto/recovery';
import benchmarkData from '../fixtures/retrieval-evaluation.json';

describe('Integration: StudyFlow Deterministic Demonstration & Benchmark Verification', () => {
  beforeEach(async () => {
    await db.encryptedMemories.clear();
    await db.relationships.clear();
    await db.vaultMeta.clear();
    searchIndex.clear();

    const phrase = generateRecoveryPhrase();
    const meta = await vault.initializeVault('StudyFlowDemoMasterKey2026!', phrase);
    await db.vaultMeta.put(meta);

    // Seed StudyFlow
    await DemoRunner.resetAndSeedStudyflow();
  });

  it('verifies all 10 StudyFlow memories are encrypted in DB and successfully decryptable', async () => {
    const list = await memoryRepo.getAllDecrypted();
    expect(list.length).toBe(10);

    const ids = list.map(m => m.id);
    expect(ids).toContain('studyflow_01_core_idea');
    expect(ids).toContain('studyflow_02_privacy_req');
    expect(ids).toContain('studyflow_06_envelope_enc');
    expect(ids).toContain('studyflow_07_contradiction_record');
  });

  it('verifies Idea Trail traversal from focus origin studyflow_02_privacy_req', async () => {
    const trail = await TrailBuilder.buildTrail('studyflow_02_privacy_req');
    expect(trail.length).toBeGreaterThanOrEqual(3);

    const originNode = trail.find(n => n.isOrigin);
    expect(originNode?.memory.id).toBe('studyflow_02_privacy_req');

    const conflictNode = trail.find(n => n.isConflict);
    expect(conflictNode).toBeDefined();
    expect(conflictNode?.memory.id).toBe('studyflow_07_contradiction_record');
  });

  it('verifies Forgotten Gems contextual rediscovery on older related memories', async () => {
    const allMemories = await memoryRepo.getAllDecrypted();
    const focusMemory = allMemories.find(m => m.id === 'studyflow_06_envelope_enc')!;

    const gems = await GemsEngine.findForgottenGems(focusMemory, allMemories);
    expect(gems.length).toBeGreaterThan(0);

    // studyflow_02_privacy_req should be highly ranked due to crypto/privacy overlap and direct edge
    const topGem = gems.find(g => g.memory.id === 'studyflow_02_privacy_req');
    expect(topGem).toBeDefined();
    expect(topGem!.hasDirectRelationship).toBe(true);
    expect(topGem!.explanation).toContain('Direct graph relationship');
  });

  it('runs retrieval benchmark test cases against index', async () => {
    const allMemories = await memoryRepo.getAllDecrypted();
    searchIndex.rebuild(allMemories);

    for (const tc of benchmarkData.testCases) {
      const results = searchIndex.search(tc.query, 3);

      if (tc.type === 'direct-match' || tc.type === 'paraphrased') {
        const topResult = results[0];
        expect(topResult).toBeDefined();
        expect(tc.expectedMemoryIds).toContain(topResult.memory.id);
      } else if (tc.type === 'insufficient_evidence' || tc.type === 'unrelated_negative') {
        // Query has no match in index or score is zero
        const relevantMatches = results.filter(r => r.score > 2.0);
        expect(relevantMatches.length).toBe(0);
      }
    }
  });
});
