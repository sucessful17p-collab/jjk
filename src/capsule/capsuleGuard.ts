import { CapsuleBuilder } from './capsuleBuilder';
import type { ContextCapsule } from '../types';

export class CapsuleGuard {
  /**
   * Approves a capsule and seals its payload digest.
   */
  public static async approveCapsule(
    capsule: ContextCapsule,
    finalExcerpts: string[],
    finalMemoryIds: string[]
  ): Promise<ContextCapsule> {
    const updatedDigest = await CapsuleBuilder.computePayloadDigest(
      capsule.purpose,
      finalExcerpts,
      finalMemoryIds,
      capsule.attachmentDigest
    );

    return {
      ...capsule,
      selectedExcerpts: finalExcerpts,
      selectedMemoryIds: finalMemoryIds,
      payloadDigest: updatedDigest,
      approvedAt: Date.now(),
      status: 'approved',
    };
  }

  /**
   * Strict pre-flight validation. Verifies:
   * 1. Status is 'approved'
   * 2. Has an approvedAt timestamp
   * 3. Deterministic SHA-256 digest of payload matches exact recorded payloadDigest
   *
   * Throws Error if any verification invariant fails.
   */
  public static async assertCanTransmit(
    capsule: ContextCapsule,
    transmittingExcerpts: string[],
    transmittingMemoryIds: string[]
  ): Promise<void> {
    if (capsule.status !== 'approved') {
      throw new Error(
        `Context Capsule transmission blocked: Status is "${capsule.status}", but "approved" is required.`
      );
    }

    if (!capsule.approvedAt) {
      throw new Error(
        'Context Capsule transmission blocked: Missing explicit approval timestamp.'
      );
    }

    const currentDigest = await CapsuleBuilder.computePayloadDigest(
      capsule.purpose,
      transmittingExcerpts,
      transmittingMemoryIds,
      capsule.attachmentDigest
    );

    if (currentDigest !== capsule.payloadDigest) {
      throw new Error(
        `Context Capsule tampering detected: Computed digest "${currentDigest}" does not match approved digest "${capsule.payloadDigest}". Cloud transmission aborted.`
      );
    }
  }
}
