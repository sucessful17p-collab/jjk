import { sha256 } from '../crypto/hashing';
import { memoryRepo } from '../db/memoryRepo';
import type { MemoryClaim, EvidenceReference, MemoryReceipt, Memory } from '../types';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  claimValidations: {
    claimId: string;
    isValid: boolean;
    errors: string[];
  }[];
}

/**
 * Strictly verifies Memory Receipt invariants against stored decrypted memories.
 */
export async function validateMemoryReceipt(
  receipt: MemoryReceipt,
  memoriesCache?: Map<string, Memory>
): Promise<ValidationResult> {
  const globalErrors: string[] = [];
  const claimValidations: ValidationResult['claimValidations'] = [];

  for (const claim of receipt.claims) {
    const claimErrors: string[] = [];

    // Classification check: Insufficient evidence should have no misleading evidence links
    if (claim.classification === 'insufficient' && claim.evidence.length > 0) {
      claimErrors.push(`Claim "${claim.id}" is marked insufficient but provides evidence references.`);
    }

    // Inference classification should not claim to be verbatim
    if (claim.classification === 'verbatim' && claim.evidence.length === 0) {
      claimErrors.push(`Claim "${claim.id}" is marked verbatim but provides no evidence.`);
    }

    for (const ref of claim.evidence) {
      // 1. Fetch referenced memory
      let mem: Memory | null = null;
      if (memoriesCache && memoriesCache.has(ref.memoryId)) {
        mem = memoriesCache.get(ref.memoryId)!;
      } else {
        mem = await memoryRepo.getDecryptedById(ref.memoryId);
      }

      if (!mem) {
        claimErrors.push(`Referenced memory ${ref.memoryId} does not exist or has been deleted.`);
        continue;
      }

      // 2. Fetch specific version content
      let targetContent = mem.content;
      if (ref.memoryVersion !== mem.version) {
        const historical = mem.history?.find(h => h.version === ref.memoryVersion);
        if (!historical) {
          claimErrors.push(
            `Memory ${ref.memoryId} version ${ref.memoryVersion} does not exist in history.`
          );
          continue;
        }
        targetContent = historical.content;
      }

      // 3. Offset bounds check
      if (
        ref.startOffset < 0 ||
        ref.endOffset > targetContent.length ||
        ref.startOffset >= ref.endOffset
      ) {
        claimErrors.push(
          `Invalid offsets [${ref.startOffset}, ${ref.endOffset}] for memory ${ref.memoryId} (length: ${targetContent.length}).`
        );
        continue;
      }

      // 4. Exact substring equality check
      const actualSubstring = targetContent.substring(ref.startOffset, ref.endOffset);
      if (actualSubstring !== ref.quote) {
        claimErrors.push(
          `Quotation mismatch: Expected "${ref.quote}", but found "${actualSubstring}" at offsets [${ref.startOffset}, ${ref.endOffset}].`
        );
        continue;
      }

      // 5. Quote hash verification
      const computedHash = await sha256(ref.quote);
      if (computedHash !== ref.quoteHash) {
        claimErrors.push(
          `Quote hash mismatch: Recorded "${ref.quoteHash}", computed "${computedHash}".`
        );
      }
    }

    claimValidations.push({
      claimId: claim.id,
      isValid: claimErrors.length === 0,
      errors: claimErrors,
    });

    if (claimErrors.length > 0) {
      globalErrors.push(...claimErrors);
    }
  }

  return {
    isValid: globalErrors.length === 0,
    errors: globalErrors,
    claimValidations,
  };
}
