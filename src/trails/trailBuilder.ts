import { RelationshipStore } from './relationshipStore';
import { memoryRepo } from '../db/memoryRepo';
import type { Memory, MemoryRelationship } from '../types';

export interface TrailNode {
  memory: Memory;
  relationship?: MemoryRelationship;
  isOrigin: boolean;
  isConflict: boolean;
}

export class TrailBuilder {
  /**
   * Constructs a connected chronological trail radiating from a focus memory.
   */
  public static async buildTrail(focusMemoryId: string): Promise<TrailNode[]> {
    const focusMemory = await memoryRepo.getDecryptedById(focusMemoryId);
    if (!focusMemory) return [];

    const relationships = await RelationshipStore.getRelationshipsForMemory(focusMemoryId);
    const relatedMemoryIds = new Set<string>();

    for (const rel of relationships) {
      if (rel.sourceMemoryId !== focusMemoryId) relatedMemoryIds.add(rel.sourceMemoryId);
      if (rel.targetMemoryId !== focusMemoryId) relatedMemoryIds.add(rel.targetMemoryId);
    }

    const trailNodes: TrailNode[] = [
      {
        memory: focusMemory,
        isOrigin: true,
        isConflict: false,
      }
    ];

    for (const otherId of relatedMemoryIds) {
      const otherMem = await memoryRepo.getDecryptedById(otherId);
      if (!otherMem || otherMem.isArchived) continue;

      const rel = relationships.find(
        r =>
          (r.sourceMemoryId === otherId && r.targetMemoryId === focusMemoryId) ||
          (r.targetMemoryId === otherId && r.sourceMemoryId === focusMemoryId)
      );

      trailNodes.push({
        memory: otherMem,
        relationship: rel,
        isOrigin: false,
        isConflict: rel?.type === 'CONTRADICTS',
      });
    }

    // Sort chronologically ascending to depict thought evolution over time
    return trailNodes.sort((a, b) => a.memory.createdAt - b.memory.createdAt);
  }
}
