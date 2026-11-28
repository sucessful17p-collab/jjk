import { ReceiptGenerator } from './receiptGenerator';
import { validateMemoryReceipt } from './receiptValidator';
import type { ContextCapsule, EvidenceReference, Memory } from '../types';
import type { SecondOpinionOutputSchema } from '../ai/taskRegistry';
import type { z } from 'zod';

export type SecondOpinionClaims = z.infer<typeof SecondOpinionOutputSchema>;
export interface VerifiedSecondOpinionClaim {
  text: string;
  quote: string;
  noteId: string;
  verified: boolean;
  evidence?: EvidenceReference;
}

/** Verifies each model quote via the same receipt generator/verifier against
 * the exact reviewed capsule excerpt bytes, never the wider vault text. */
export async function verifySecondOpinionClaims(
  claims: SecondOpinionClaims['claims'],
  capsule: ContextCapsule,
  sourceMemories: Memory[],
): Promise<VerifiedSecondOpinionClaim[]> {
  const selected = new Map<string, Memory>();
  capsule.selectedMemoryIds.forEach((id, index) => {
    const source = sourceMemories.find(memory => memory.id === id);
    if (!source || !capsule.selectedExcerpts[index]) return;
    selected.set(id, { ...source, content: capsule.selectedExcerpts[index] });
  });

  const verified: VerifiedSecondOpinionClaim[] = [];
  for (const claim of claims) {
    const source = selected.get(claim.noteId);
    const receipt = await ReceiptGenerator.createReceipt(
      'Cloud second opinion claim verification',
      claim.text,
      [{ text: claim.text, classification: 'verbatim', targetMemoryId: claim.noteId, quoteSnippet: claim.quote }],
      source ? [source] : [],
      'SDK_REPORTED_IN_CLOUD',
      capsule.id,
    );
    const validation = await validateMemoryReceipt(receipt, source ? new Map([[source.id, source]]) : new Map());
    const isVerified = validation.isValid && receipt.claims[0]?.evidence.length === 1;
    verified.push({
      ...claim,
      verified: isVerified,
      ...(isVerified ? { evidence: receipt.claims[0].evidence[0] } : {}),
    });
  }
  return verified;
}
