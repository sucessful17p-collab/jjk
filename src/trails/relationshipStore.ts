import { db } from '../db/database';
import type {
  MemoryRelationship,
  RelationshipType,
  RelationshipProvenance,
} from '../types';

export class RelationshipStore {
  /**
   * Generates a deterministic canonical ID to prevent duplicate edges.
   */
  public static makeCanonicalId(
    sourceId: string,
    targetId: string,
    type: RelationshipType
  ): { id: string; canonSource: string; canonTarget: string } {
    if (type === 'RELATED_TO' || type === 'CONTRADICTS') {
      // Symmetric relationships use sorted order
      const [canonSource, canonTarget] = [sourceId, targetId].sort();
      return {
        id: `rel_${type}_${canonSource}_${canonTarget}`,
        canonSource,
        canonTarget,
      };
    }
    // Directional (DERIVED_FROM) preserves exact direction
    return {
      id: `rel_${type}_${sourceId}_${targetId}`,
      canonSource: sourceId,
      canonTarget: targetId,
    };
  }

  /**
   * Adds or updates a relationship edge with provenance conflict rules.
   * User-confirmed relationships cannot be downgraded by AI suggestions.
   */
  public static async createRelationship(
    sourceMemoryId: string,
    targetMemoryId: string,
    type: RelationshipType,
    provenance: RelationshipProvenance,
    rationale?: string
  ): Promise<MemoryRelationship> {
    if (sourceMemoryId === targetMemoryId) {
      throw new Error('Self-referential relationships are prohibited.');
    }

    const { id, canonSource, canonTarget } = this.makeCanonicalId(
      sourceMemoryId,
      targetMemoryId,
      type
    );

    const existing = await db.relationships.get(id);
    if (existing) {
      // Guard: Never let AI_SUGGESTED overwrite USER_CONFIRMED
      if (existing.provenance === 'USER_CONFIRMED' && provenance === 'AI_SUGGESTED') {
        return existing;
      }
    }

    const rel: MemoryRelationship = {
      id,
      sourceMemoryId: canonSource,
      targetMemoryId: canonTarget,
      type,
      provenance,
      rationale,
      createdAt: existing ? existing.createdAt : Date.now(),
    };

    await db.relationships.put(rel);
    return rel;
  }

  /**
   * Fetches all relationships involving a specific memory.
   */
  public static async getRelationshipsForMemory(
    memoryId: string
  ): Promise<MemoryRelationship[]> {
    return await db.relationships
      .filter(r => r.sourceMemoryId === memoryId || r.targetMemoryId === memoryId)
      .toArray();
  }

  /**
   * Deletes a relationship.
   */
  public static async deleteRelationship(id: string): Promise<void> {
    await db.relationships.delete(id);
  }

  /**
   * Retrieves all registered relationships.
   */
  public static async getAllRelationships(): Promise<MemoryRelationship[]> {
    return await db.relationships.toArray();
  }
}
