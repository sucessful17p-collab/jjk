import { sha256, canonicalJsonStringify } from '../crypto/hashing';
import type { ContextCapsule, Memory } from '../types';

export interface ExcerptItem {
  memoryId: string;
  title: string;
  excerpt: string;
  reason: string;
}

export class CapsuleBuilder {
  /**
   * Generates a deterministic payload object from excerpts and purpose.
   */
  public static buildCanonicalPayload(
    purpose: string,
    excerpts: string[],
    selectedMemoryIds: string[],
    attachmentDigest?: string
  ): Record<string, unknown> {
    return {
      purpose: purpose.trim(),
      selectedExcerpts: excerpts.map(e => e.trim()),
      selectedMemoryIds: [...selectedMemoryIds].sort(),
      ...(attachmentDigest ? { attachmentDigest } : {}),
    };
  }

  /**
   * Computes the SHA-256 digest of the canonical payload representation.
   */
  public static async computePayloadDigest(
    purpose: string,
    excerpts: string[],
    selectedMemoryIds: string[],
    attachmentDigest?: string
  ): Promise<string> {
    const canonical = CapsuleBuilder.buildCanonicalPayload(purpose, excerpts, selectedMemoryIds, attachmentDigest);
    const serialized = canonicalJsonStringify(canonical);
    return await sha256(serialized);
  }

  /**
   * Creates an initial Draft Context Capsule with extracted candidate excerpts.
   */
  public static async createDraftCapsule(
    purpose: string,
    candidates: { memory: Memory; reason: string }[],
    maxExcerptLength: number = 300
  ): Promise<{ capsule: ContextCapsule; excerptItems: ExcerptItem[] }> {
    const capsuleId = 'capsule_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now();
    const selectedMemoryIds: string[] = [];
    const selectedExcerpts: string[] = [];
    const excerptItems: ExcerptItem[] = [];

    for (const item of candidates) {
      const excerpt = item.memory.content.length > maxExcerptLength
        ? item.memory.content.slice(0, maxExcerptLength) + '...'
        : item.memory.content;

      selectedMemoryIds.push(item.memory.id);
      selectedExcerpts.push(excerpt);
      excerptItems.push({
        memoryId: item.memory.id,
        title: item.memory.title,
        excerpt,
        reason: item.reason,
      });
    }

    const payloadDigest = await CapsuleBuilder.computePayloadDigest(
      purpose,
      selectedExcerpts,
      selectedMemoryIds
    );

    const capsule: ContextCapsule = {
      id: capsuleId,
      purpose,
      selectedMemoryIds,
      selectedExcerpts,
      excludedMemoryIds: [],
      payloadDigest,
      status: 'awaiting_approval',
    };

    return { capsule, excerptItems };
  }
}
