import { describe, it, expect } from 'vitest';
import { CapsuleBuilder } from '../../src/capsule/capsuleBuilder';
import { CapsuleGuard } from '../../src/capsule/capsuleGuard';
import type { Memory } from '../../src/types';

describe('Private Context Capsule Subsystem', () => {
  const mockMemory: Memory = {
    id: 'mem_capsule_test',
    title: 'Zero Knowledge Protocol',
    content: 'Student privacy requires that no unapproved excerpts leave the client device.',
    tags: ['privacy'],
    createdAt: 1000,
    updatedAt: 1000,
    isArchived: false,
    version: 1,
  };

  it('creates draft capsule with deterministic SHA-256 digest', async () => {
    const { capsule, excerptItems } = await CapsuleBuilder.createDraftCapsule(
      'Synthesize privacy rules',
      [{ memory: mockMemory, reason: 'Contains student privacy rule' }]
    );

    expect(capsule.id).toBeDefined();
    expect(capsule.status).toBe('awaiting_approval');
    expect(capsule.selectedMemoryIds).toContain(mockMemory.id);
    expect(capsule.payloadDigest.length).toBe(64);
    expect(excerptItems.length).toBe(1);
  });

  it('approves capsule and validates transmission pre-flight', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule(
      'Synthesize privacy rules',
      [{ memory: mockMemory, reason: 'Test reason' }]
    );

    // Prior to approval, assertCanTransmit must throw
    await expect(
      CapsuleGuard.assertCanTransmit(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds)
    ).rejects.toThrow(/Status is "awaiting_approval", but "approved" is required/);

    // Approve capsule
    const approved = await CapsuleGuard.approveCapsule(
      capsule,
      capsule.selectedExcerpts,
      capsule.selectedMemoryIds
    );

    expect(approved.status).toBe('approved');
    expect(approved.approvedAt).toBeDefined();

    // assertCanTransmit must succeed now
    await expect(
      CapsuleGuard.assertCanTransmit(approved, approved.selectedExcerpts, approved.selectedMemoryIds)
    ).resolves.toBeUndefined();
  });

  it('detects tampering and aborts transmission if excerpts are modified after approval', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule(
      'Synthesize privacy rules',
      [{ memory: mockMemory, reason: 'Test reason' }]
    );

    const approved = await CapsuleGuard.approveCapsule(
      capsule,
      capsule.selectedExcerpts,
      capsule.selectedMemoryIds
    );

    // Tamper with transmitting excerpts (e.g., adding an unapproved excerpt)
    const tamperedExcerpts = [...approved.selectedExcerpts, 'UNAUTHORIZED_EXCERPT_INJECTION'];

    await expect(
      CapsuleGuard.assertCanTransmit(approved, tamperedExcerpts, approved.selectedMemoryIds)
    ).rejects.toThrow(/tampering detected/);
  });

  it('detects purpose changes after approval because purpose is part of the digest', async () => {
    const { capsule } = await CapsuleBuilder.createDraftCapsule(
      'Synthesize privacy rules',
      [{ memory: mockMemory, reason: 'Test reason' }]
    );
    const approved = await CapsuleGuard.approveCapsule(
      capsule,
      capsule.selectedExcerpts,
      capsule.selectedMemoryIds
    );

    await expect(
      CapsuleGuard.assertCanTransmit(
        { ...approved, purpose: 'A different, unapproved purpose' },
        approved.selectedExcerpts,
        approved.selectedMemoryIds
      )
    ).rejects.toThrow(/tampering detected/);
  });

  it('locks ephemeral sign video attachment digest into capsule approval', async () => {
    const digest = 'a'.repeat(64);
    const purpose = `Interpret signed clip ${digest}`;
    const payloadDigest = await CapsuleBuilder.computePayloadDigest(purpose, [], [], digest);
    const capsule = {
      id: 'sign_test', purpose, selectedMemoryIds: [], selectedExcerpts: [],
      excludedMemoryIds: [], payloadDigest, attachmentDigest: digest,
      status: 'awaiting_approval' as const,
    };
    const approved = await CapsuleGuard.approveCapsule(capsule, [], []);
    await expect(CapsuleGuard.assertCanTransmit(approved, [], [])).resolves.toBeUndefined();
    await expect(CapsuleGuard.assertCanTransmit({ ...approved, attachmentDigest: 'b'.repeat(64) }, [], []))
      .rejects.toThrow(/tampering detected/);
  });
});
