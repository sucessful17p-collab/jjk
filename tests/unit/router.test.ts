import { describe, it, expect, beforeEach } from 'vitest';
import { HybridRouter } from '../../src/ai/hybridRouter';
import { CapsuleBuilder } from '../../src/capsule/capsuleBuilder';
import { CapsuleGuard } from '../../src/capsule/capsuleGuard';
import { AuditLogger } from '../../src/audit/auditLogger';
import type { Memory } from '../../src/types';

describe('Hybrid AI Router State Machine', () => {
  const mockMemory: Memory = {
    id: 'mem_router_test',
    title: 'StudyFlow Core Vision',
    content: 'Students waste study time organizing notes. StudyFlow acts as an ambient companion.',
    tags: ['studyflow'],
    createdAt: 1000,
    updatedAt: 1000,
    isArchived: false,
    version: 1,
  };

  it('rejects unsupported task type', async () => {
    // @ts-ignore
    const res = await HybridRouter.route({ taskType: 'UNKNOWN_NONEXISTENT_TASK', input: {} });
    expect(res.success).toBe(false);
    expect(res.source).toBe('FAILED');
    expect(res.error).toContain('Unsupported task');
  });

  it('rejects invalid input schema', async () => {
    const res = await HybridRouter.route({
      taskType: 'SUMMARIZE_NOTE',
      input: { content: '' } // empty string fails min(1) constraint
    });
    expect(res.success).toBe(false);
    expect(res.source).toBe('FAILED');
    expect(res.error).toContain('Invalid input schema');
  });

  it('executes local on-device task in LOCAL_ONLY mode', async () => {
    const res = await HybridRouter.route<{ summary: string; keyPoints: string[] }>({
      taskType: 'SUMMARIZE_NOTE',
      input: { content: mockMemory.content },
      mode: 'LOCAL_ONLY',
    });

    expect(res.success).toBe(true);
    expect(res.source).toBe('STRICT_ROUTE_SUCCESS');
    expect(res.data).toBeDefined();
    expect(res.data?.summary).toBeDefined();
  });

  it('blocks cloud synthesis when Context Capsule is missing or unapproved', async () => {
    // Missing capsule
    const resMissing = await HybridRouter.route({
      taskType: 'SYNTHESIZE_MEMORIES',
      input: { topic: 'Project Roadmap', excerpts: ['Excerpt 1'] },
      mode: 'CLOUD_AFTER_APPROVAL',
    });
    expect(resMissing.success).toBe(false);
    expect(resMissing.error).toContain('approved Private Context Capsule');

    // Unapproved draft capsule
    const { capsule } = await CapsuleBuilder.createDraftCapsule('Topic', [
      { memory: mockMemory, reason: 'test' }
    ]);
    const resDraft = await HybridRouter.route({
      taskType: 'SYNTHESIZE_MEMORIES',
      input: { topic: 'Topic', excerpts: capsule.selectedExcerpts },
      mode: 'CLOUD_AFTER_APPROVAL',
      contextCapsule: capsule,
    });
    expect(resDraft.success).toBe(false);
    expect(resDraft.error).toContain('not been approved');
  });

  it('refuses to simulate cloud synthesis when Firebase is not configured', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule('Topic', [
      { memory: mockMemory, reason: 'test' }
    ]);
    const approvedCapsule = await CapsuleGuard.approveCapsule(
      capsule,
      capsule.selectedExcerpts,
      capsule.selectedMemoryIds
    );

    const res = await HybridRouter.route<{ synthesis: string }>({
      taskType: 'SYNTHESIZE_MEMORIES',
      input: { topic: 'Topic', excerpts: approvedCapsule.selectedExcerpts },
      mode: 'CLOUD_AFTER_APPROVAL',
      contextCapsule: approvedCapsule,
    });

    expect(res.success).toBe(false);
    expect(res.source).toBe('FAILED');
    expect(res.error).toContain('Firebase App Check is not configured');

    // Verify audit record was created
    const recentLogs = await AuditLogger.getRecentEvents(5);
    expect(recentLogs.some(l => l.taskType === 'SYNTHESIZE_MEMORIES' && l.status === 'FAILED')).toBe(true);
  });
});
