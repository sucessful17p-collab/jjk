import { describe, it, expect } from 'vitest';
import { ReceiptGenerator } from '../../src/receipts/receiptGenerator';
import { validateMemoryReceipt } from '../../src/receipts/receiptValidator';
import { sha256 } from '../../src/crypto/hashing';
import type { Memory, MemoryReceipt } from '../../src/types';

describe('Memory Receipts Verification Invariants', () => {
  const sourceMemory: Memory = {
    id: 'studyflow_06_envelope_enc',
    title: 'Argon2id Envelope Encryption Key Architecture',
    content: 'Key management design: AES-256-GCM symmetric data encryption key (DEK) wrapped via KEK derived with Argon2id. Master DEK is marked non-extractable.',
    tags: ['crypto', 'security'],
    createdAt: 1732669200000,
    updatedAt: 1732669200000,
    isArchived: false,
    version: 1,
    history: [
      {
        version: 1,
        title: 'Argon2id Envelope Encryption Key Architecture',
        content: 'Key management design: AES-256-GCM symmetric data encryption key (DEK) wrapped via KEK derived with Argon2id. Master DEK is marked non-extractable.',
        timestamp: 1732669200000,
      }
    ]
  };

  const memoryMap = new Map<string, Memory>([[sourceMemory.id, sourceMemory]]);

  it('builds valid evidence reference with exact offsets and matching SHA-256 quote hash', async () => {
    const quote = 'AES-256-GCM symmetric data encryption key (DEK) wrapped via KEK derived with Argon2id';
    const ref = await ReceiptGenerator.buildEvidenceReference(sourceMemory, quote);

    expect(ref).not.toBeNull();
    expect(ref!.memoryId).toBe(sourceMemory.id);
    expect(ref!.quote).toBe(quote);
    expect(ref!.startOffset).toBe(23);
    expect(ref!.endOffset).toBe(23 + quote.length);

    const expectedHash = await sha256(quote);
    expect(ref!.quoteHash).toBe(expectedHash);
  });

  it('validates a correct receipt and confirms all invariants pass', async () => {
    const quote = 'Master DEK is marked non-extractable';
    const receipt = await ReceiptGenerator.createReceipt(
      'Is the master key extractable in browser DOM?',
      'The master DEK is imported as non-extractable in Web Crypto.',
      [
        {
          text: 'Master DEK cannot be exported or inspected in DOM.',
          classification: 'verbatim',
          targetMemoryId: sourceMemory.id,
          quoteSnippet: quote,
        }
      ],
      [sourceMemory],
      'STRICT_ROUTE_SUCCESS'
    );

    expect(receipt.isVerified).toBe(true);
    expect(receipt.claims[0].evidence.length).toBe(1);
    expect(receipt.failedInvariants?.length || 0).toBe(0);
  });

  it('detects quotation mismatch when quote text differs from offset substring', async () => {
    const genuineQuote = 'Master DEK is marked non-extractable';
    const genuineHash = await sha256(genuineQuote);

    const corruptReceipt: MemoryReceipt = {
      query: 'Query',
      answerText: 'Answer',
      claims: [
        {
          id: 'claim_corrupt',
          text: 'Falsified claim',
          classification: 'verbatim',
          evidence: [
            {
              memoryId: sourceMemory.id,
              memoryVersion: 1,
              quote: 'Master DEK is completely readable in plaintext', // falsified quote
              startOffset: sourceMemory.content.indexOf(genuineQuote),
              endOffset: sourceMemory.content.indexOf(genuineQuote) + genuineQuote.length,
              quoteHash: genuineHash,
            }
          ]
        }
      ],
      isVerified: false,
      generatedAt: Date.now(),
      processingSource: 'STRICT_ROUTE_SUCCESS',
    };

    const val = await validateMemoryReceipt(corruptReceipt, memoryMap);
    expect(val.isValid).toBe(false);
    expect(val.errors.some(e => e.includes('Quotation mismatch'))).toBe(true);
  });

  it('detects invalid memory ID reference', async () => {
    const invalidReceipt: MemoryReceipt = {
      query: 'Query',
      answerText: 'Answer',
      claims: [
        {
          id: 'claim_ghost',
          text: 'Ghost claim',
          classification: 'verbatim',
          evidence: [
            {
              memoryId: 'non_existent_memory_id',
              memoryVersion: 1,
              quote: 'some quote',
              startOffset: 0,
              endOffset: 10,
              quoteHash: 'hash',
            }
          ]
        }
      ],
      isVerified: false,
      generatedAt: Date.now(),
      processingSource: 'STRICT_ROUTE_SUCCESS',
    };

    const val = await validateMemoryReceipt(invalidReceipt, memoryMap);
    expect(val.isValid).toBe(false);
    expect(val.errors.some(e => e.includes('does not exist or has been deleted'))).toBe(true);
  });
});
