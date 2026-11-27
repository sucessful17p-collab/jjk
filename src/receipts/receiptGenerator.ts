import { sha256 } from '../crypto/hashing';
import { validateMemoryReceipt } from './receiptValidator';
import type {
  Memory,
  MemoryReceipt,
  MemoryClaim,
  EvidenceReference,
  InferenceSource,
  ClaimClassification
} from '../types';

export interface RawClaimInput {
  text: string;
  classification: ClaimClassification;
  targetMemoryId?: string;
  quoteSnippet?: string;
  confidenceExplanation?: string;
}

export class ReceiptGenerator {
  /**
   * Generates verifiable evidence references by locating quote snippets within source memories.
   */
  public static async buildEvidenceReference(
    memory: Memory,
    quoteSnippet: string
  ): Promise<EvidenceReference | null> {
    const cleanSnippet = quoteSnippet.trim();
    if (!cleanSnippet) return null;

    const startOffset = memory.content.indexOf(cleanSnippet);
    if (startOffset === -1) {
      // Snippet not found verbatim
      return null;
    }

    const endOffset = startOffset + cleanSnippet.length;
    const quoteHash = await sha256(cleanSnippet);

    return {
      memoryId: memory.id,
      memoryVersion: memory.version,
      quote: cleanSnippet,
      startOffset,
      endOffset,
      quoteHash,
    };
  }

  /**
   * Assembles a structured MemoryReceipt and validates all cryptographic invariants.
   */
  public static async createReceipt(
    query: string,
    answerText: string,
    rawClaims: RawClaimInput[],
    sourceMemories: Memory[],
    processingSource: InferenceSource,
    capsuleId?: string
  ): Promise<MemoryReceipt> {
    const memoryMap = new Map<string, Memory>();
    for (const mem of sourceMemories) {
      memoryMap.set(mem.id, mem);
    }

    const claims: MemoryClaim[] = [];

    for (let i = 0; i < rawClaims.length; i++) {
      const item = rawClaims[i];
      const evidenceList: EvidenceReference[] = [];

      if (item.targetMemoryId && item.quoteSnippet) {
        const mem = memoryMap.get(item.targetMemoryId);
        if (mem) {
          const ev = await ReceiptGenerator.buildEvidenceReference(mem, item.quoteSnippet);
          if (ev) {
            evidenceList.push(ev);
          }
        }
      }

      claims.push({
        id: `claim_${i + 1}_${Date.now()}`,
        text: item.text,
        evidence: evidenceList,
        classification: item.classification,
        confidenceExplanation: item.confidenceExplanation,
      });
    }

    const receipt: MemoryReceipt = {
      query,
      answerText,
      claims,
      isVerified: false,
      generatedAt: Date.now(),
      processingSource,
      capsuleId,
      failedInvariants: [],
    };

    // Run strict validation
    const valResult = await validateMemoryReceipt(receipt, memoryMap);
    receipt.isVerified = valResult.isValid;
    if (!valResult.isValid) {
      receipt.failedInvariants = valResult.errors;
    }

    return receipt;
  }
}
