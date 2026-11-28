import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CapsuleBuilder } from '../../src/capsule/capsuleBuilder';
import { CapsuleGuard } from '../../src/capsule/capsuleGuard';
import { CloudInferenceProvider } from '../../src/ai/cloudInference';
import { HybridRouter } from '../../src/ai/hybridRouter';
import { memoryRepo } from '../../src/db/memoryRepo';
import { verifySecondOpinionClaims } from '../../src/receipts/secondOpinionVerifier';
import { aggregateHybridLedger } from '../../src/audit/hybridLedger';
import * as firebaseConfig from '../../src/config/firebase';
import type { AuditEvent, ContextCapsule, Memory } from '../../src/types';

const source: Memory = {
  id: 'note-1', title: 'Biology revision', content: 'Mitochondria release energy through cellular respiration.',
  tags: ['biology'], createdAt: 1, updatedAt: 1, isArchived: false, version: 1,
};

describe('Hybrid Trust Panel', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('marks exact quotes verified and unsupported quotes unbacked', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule('Explain energy release', [{ memory: source, reason: 'test' }]);
    const approved = await CapsuleGuard.approveCapsule(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds);
    const result = await verifySecondOpinionClaims([
      { text: 'Respiration releases energy.', quote: 'Mitochondria release energy through cellular respiration.', noteId: source.id },
      { text: 'Mitochondria produce oxygen.', quote: 'Mitochondria produce oxygen.', noteId: source.id },
      { text: 'A fabricated source.', quote: 'Mitochondria release energy through cellular respiration.', noteId: 'invented-note' },
    ], approved, [source]);
    expect(result.map(claim => claim.verified)).toEqual([true, false, false]);
    expect(result[0].evidence?.startOffset).toBe(0);
    expect(result[0].evidence?.quoteHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('capsule guard rejects changed excerpts before transmission', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule('Explain', [{ memory: source, reason: 'test' }]);
    const approved = await CapsuleGuard.approveCapsule(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds);
    const providerSpy = vi.spyOn(CloudInferenceProvider, 'executeWithCapsule');
    const appCheckSpy = vi.spyOn(firebaseConfig, 'initAppCheck');
    const tampered: ContextCapsule = { ...approved, selectedExcerpts: [...approved.selectedExcerpts, 'changed after approval'] };
    const result = await HybridRouter.route({
      taskType: 'SECOND_OPINION',
      input: { question: 'Explain', contextExcerpts: tampered.selectedExcerpts },
      mode: 'CLOUD_AFTER_APPROVAL', contextCapsule: tampered,
    });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/tampering detected/i);
    // The provider boundary is invoked, but CapsuleGuard rejects before its
    // Firebase imports/App Check/model request; no SDK call can be made.
    expect(providerSpy).toHaveBeenCalledTimes(1);
    expect(appCheckSpy).not.toHaveBeenCalled();
  });

  it('blocks explicitly local-only notes before invoking the cloud provider', async () => {
    const localOnlySource = { ...source, localOnly: true };
    vi.spyOn(memoryRepo, 'getDecryptedById').mockResolvedValue(localOnlySource);
    const { capsule } = await CapsuleBuilder.createDraftCapsule('Explain', [{ memory: source, reason: 'test' }]);
    const approved = await CapsuleGuard.approveCapsule(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds);
    const providerSpy = vi.spyOn(CloudInferenceProvider, 'executeWithCapsule');
    const result = await HybridRouter.route({
      taskType: 'SECOND_OPINION',
      input: { question: 'Explain', contextExcerpts: approved.selectedExcerpts },
      mode: 'CLOUD_AFTER_APPROVAL', contextCapsule: approved,
    });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/local-only/i);
    expect(providerSpy).not.toHaveBeenCalled();
  });

  it('aggregates real ledger event percentages, medians, bytes, and demo data', () => {
    const base = (id: string, actualSource: AuditEvent['actualSource'], durationMs: number, extra: Partial<AuditEvent> = {}): AuditEvent => ({
      id, requestId: id, taskType: 'ANSWER_QUESTION', provider: 'CHROME_PROMPT_API', requestedMode: 'LOCAL_ONLY', actualSource,
      modelId: 'test', relatedMemoryIds: [], startTime: 100, completionTime: 100 + durationMs, durationMs, status: 'SUCCESS', ...extra,
    });
    const ledger = aggregateHybridLedger([
      base('d1', 'SDK_REPORTED_ON_DEVICE', 50), base('d2', 'SDK_REPORTED_ON_DEVICE', 150),
      base('c1', 'SDK_REPORTED_IN_CLOUD', 100, { capsuleExcerptCount: 2, capsulePayloadBytes: 300 }),
      base('c2', 'SDK_REPORTED_IN_CLOUD', 300, { capsuleExcerptCount: 1, capsulePayloadBytes: 700 }),
      base('l1', 'STRICT_ROUTE_SUCCESS', 10),
    ], [{ ...source, id: 'studyflow_demo-note' }, { ...source, id: 'local', localOnly: true }], 100);
    expect(ledger.onDevicePercent).toBe(50);
    expect(ledger.cloudPercent).toBe(50);
    expect(ledger.medianOnDeviceLatencyMs).toBe(100);
    expect(ledger.medianCloudLatencyMs).toBe(200);
    expect(ledger.cloudCallsAvoided).toBe(3);
    expect(ledger.capsuleExcerptsSent).toBe(3);
    expect(ledger.capsulePayloadBytesSent).toBe(1000);
    expect(ledger.sessionBytesSent).toBe(1000);
    expect(ledger.localOnlyNotes).toBe(1);
    expect(ledger.demoDataPresent).toBe(true);
  });
});
