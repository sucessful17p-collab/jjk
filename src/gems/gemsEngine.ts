import { db } from '../db/database';
import { tokenize } from '../search/indexer';
import { RelationshipStore } from '../trails/relationshipStore';
import type { Memory } from '../types';

export interface GemCandidate {
  memory: Memory;
  score: number;
  explanation: string;
  matchedTags: string[];
  overlappingTerms: string[];
  hasDirectRelationship: boolean;
}

export class GemsEngine {
  /**
   * Manually triggered rediscovery of past memories relevant to a current focus memory.
   */
  public static async findForgottenGems(
    focusMemory: Memory,
    allMemories: Memory[],
    limit: number = 4
  ): Promise<GemCandidate[]> {
    const now = Date.now();
    // Exclude focus memory, archived memories, and memories updated in the last 24 hours
    const minAgeMs = 24 * 60 * 60 * 1000;

    // Load user feedback (dismissed/snoozed)
    const feedbackList = await db.gemsFeedback
      .filter(f => f.contextMemoryId === focusMemory.id)
      .toArray();

    const feedbackMap = new Map(feedbackList.map(f => [f.memoryId, f]));

    const existingRels = await RelationshipStore.getRelationshipsForMemory(focusMemory.id);
    const relatedIds = new Set(
      existingRels.map(r => (r.sourceMemoryId === focusMemory.id ? r.targetMemoryId : r.sourceMemoryId))
    );

    const focusTokens = new Set(tokenize(`${focusMemory.title} ${focusMemory.content}`));
    const focusTags = new Set(focusMemory.tags.map(t => t.toLowerCase()));

    const candidates: GemCandidate[] = [];

    for (const mem of allMemories) {
      if (mem.id === focusMemory.id || mem.isArchived) continue;

      // Check feedback snooze / dismissal
      const fb = feedbackMap.get(mem.id);
      if (fb) {
        if (fb.status === 'DISMISSED') continue;
        if (fb.status === 'SNOOZED' && fb.snoozeUntil && fb.snoozeUntil > now) continue;
      }

      // Check age: prefer memories that haven't been modified very recently
      const ageDays = Math.max(1, Math.round((now - mem.createdAt) / (24 * 3600 * 1000)));

      // Explainable Signals:
      // 1. Tag overlap
      const matchedTags = mem.tags.filter(t => focusTags.has(t.toLowerCase()));

      // 2. Token overlap
      const memTokens = tokenize(`${mem.title} ${mem.content}`);
      const overlappingTerms = Array.from(new Set(memTokens.filter(t => focusTokens.has(t))));

      // 3. User-confirmed or existing relationship
      const hasDirectRelationship = relatedIds.has(mem.id);

      // Require meaningful overlap
      if (matchedTags.length === 0 && overlappingTerms.length < 2 && !hasDirectRelationship) {
        continue;
      }

      // Transparent scoring
      let score = 0;
      const reasons: string[] = [];

      if (hasDirectRelationship) {
        score += 30;
        reasons.push('Direct graph relationship');
      }

      if (matchedTags.length > 0) {
        score += matchedTags.length * 15;
        reasons.push(`Shared tags (${matchedTags.join(', ')})`);
      }

      if (overlappingTerms.length >= 2) {
        score += Math.min(30, overlappingTerms.length * 5);
        reasons.push(`${overlappingTerms.length} common concepts (${overlappingTerms.slice(0, 3).join(', ')})`);
      }

      if (ageDays >= 7) {
        score += 10;
        reasons.push(`Created ${ageDays} days ago`);
      }

      candidates.push({
        memory: mem,
        score,
        explanation: reasons.join(' · '),
        matchedTags,
        overlappingTerms,
        hasDirectRelationship,
      });
    }

    return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /**
   * Records user action on a gem (DISMISSED, SNOOZED, ACCEPTED).
   */
  public static async recordFeedback(
    memoryId: string,
    contextMemoryId: string,
    status: 'DISMISSED' | 'SNOOZED' | 'ACCEPTED'
  ): Promise<void> {
    const id = `${memoryId}_${contextMemoryId}`;
    const snoozeUntil = status === 'SNOOZED' ? Date.now() + 7 * 24 * 3600 * 1000 : undefined;

    await db.gemsFeedback.put({
      id,
      memoryId,
      contextMemoryId,
      status,
      updatedAt: Date.now(),
      snoozeUntil,
    });
  }
}
