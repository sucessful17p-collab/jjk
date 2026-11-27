# MindVault V4 — Differentiation Evidence & Verification

## 1. Differentiator 1: Evidence-Backed Memory Receipts (Zero Hallucination Citations)

### The Problem in Existing Tools:
Mainstream AI note tools (e.g., Mem, Notion AI, Reflect) display citations as simple note titles or footnotes. LLMs frequently hallucinate quotations, attribute statements to the wrong document, or paraphrase contradictory claims without indicating that the text was modified.

### MindVault's Verified Solution:
- **Exact Offset Slicing:** Citations contain `startOffset` and `endOffset`. MindVault inspects the actual underlying note version to ensure `content.substring(startOffset, endOffset) === quote`.
- **Cryptographic Quote Hashing:** Citations calculate `SHA-256(quote)` and verify against `quoteHash`.
- **Honest Claim Classification:**
  - `verbatim`: Byte-for-byte exact quotation.
  - `source_linked_interpretation`: Paraphrased interpretation with linked source excerpt.
  - `inference`: Derived conclusion clearly demarcated as AI interpretation, never passed off as historical fact.
  - `conflicting`: Opposing statements highlighted side-by-side.
  - `insufficient`: System truthfully abstains when evidence is inadequate.

---

## 2. Differentiator 2: The Private Context Capsule

### The Problem in Existing Tools:
When users ask a question in cloud-backed AI tools, their entire note vault or large context windows are transmitted across the network without user visibility. Users have no granular control over what leaves their machine.

### MindVault's Verified Solution:
- **Candidate Excerpt Extraction:** MindVault extracts only the smallest relevant excerpts needed for the query.
- **Interactive Review:** The user inspects why each excerpt was included and can remove or redact excerpts before approval.
- **Deterministic Digest Locking:** The payload is canonically serialized into JSON (sorted keys) and hashed via `SHA-256`.
- **Pre-Flight Assertion (`CapsuleGuard`):** Right before transmission, the capsule is re-hashed. The Firebase AI Logic request is then built only from the approved purpose and excerpts; unrelated caller input is not appended to the prompt.

---

## 3. Differentiator 3: Genuine Hybrid Inference & Processing Source Transparency

### The Problem in Existing Tools:
Products often advertise "Local AI" while silently falling back to OpenAI or cloud servers whenever local execution fails, misleading the user about data egress.

### MindVault's Verified Solution:
- **Strict State Machine:** Firebase AI Logic `ONLY_ON_DEVICE` enforces local Prompt API execution without network fallback. When Firebase is unconfigured or unsupported, the existing Prompt API / deterministic offline fallback remains local.
- **Auditable Metadata:** Every request records its real execution provenance (`SDK_REPORTED_ON_DEVICE`, `SDK_REPORTED_IN_CLOUD`, `STRICT_ROUTE_SUCCESS`).
- **Privacy Center:** Users can inspect the exact timeline of requests, durations, providers, and context digests.

## 4. Differentiator 4: Thought Continuity During Capture

As a user writes, Smart Capture searches only the unlocked in-memory index and shows a small set of related earlier thoughts with matched terms and excerpts. This gives the user immediate context without background uploads, automatic graph edits, or intrusive reminders.
