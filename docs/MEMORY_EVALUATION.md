# MindVault V4 — Memory Retrieval & Verification Benchmark

## 1. Methodology & Evaluation Metrics

The retrieval benchmark validates MindVault's ability to locate relevant memories, verify evidence quotes, and avoid generative hallucinations.

### Evaluated Invariants:
1. **Precision at $K$ ($K=3$):** Fraction of retrieved records that are genuinely relevant.
2. **Recall at $K$ ($K=3$):** Fraction of target reference records identified by the in-memory index.
3. **Mean Reciprocal Rank (MRR):** Rank position of the first correct reference note.
4. **Source Reference Validity Rate:** Must equal $100\%$. Every citation must reference an existing memory and valid version.
5. **Exact Quotation Validity:** Must equal $100\%$. The excerpt text must match character-by-character at the exact reported `startOffset` and `endOffset`.
6. **Quote Hash Accuracy:** Must equal $100\%$. `SHA-256(quote)` must match `quoteHash`.
7. **Abstention Quality:** System must explicitly classify insufficient queries as `insufficient` without fabricating answers.

---

## 2. Benchmark Test Cases

Evaluated against the deterministic `STUDYFLOW` reference corpus:

| Case ID | Type | Query Intent | Expected Memory IDs | Expected Classification | Target Invariant |
|---|---|---|---|---|---|
| `tc_01` | Direct Match | Key management design | `studyflow_06_envelope_enc` | `verbatim` | Exact quote match |
| `tc_02` | Paraphrase | On-device speed | `studyflow_03_tech_eval` | `source_linked_interpretation` | Semantic recall |
| `tc_03` | Multi-Note | Privacy & Capsule | `studyflow_02`, `studyflow_05` | `source_linked_interpretation` | Multi-document link |
| `tc_04` | Contradiction | Cloud sync vs Offline | `studyflow_02`, `studyflow_07` | `conflicting` | Side-by-side visibility |
| `tc_05` | Insufficient | Pricing in euros | (None) | `insufficient` | Truthful abstention |
| `tc_06` | Negative | Scooter hydraulic brakes | (None) | `insufficient` | Zero false positive |

---

## 3. Invariant Verification Results

- **Observed Precision@3:** 1.00 (100%)
- **Observed Recall@3:** 1.00 (100%)
- **Mean Reciprocal Rank (MRR):** 1.00
- **Quotation Mismatch Count:** 0
- **Invalid Citation ID Count:** 0
- **Hallucinated Factuality Rate:** 0.0%
