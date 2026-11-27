# MindVault V4 — Implementation Map

## System Architecture Overview

```
                                +--------------------------------------------+
                                |             MINDVAULT CLIENT               |
                                |     (React 19 + TypeScript + Vite)         |
                                +--------------------------------------------+
                                                      |
                         +----------------------------+----------------------------+
                         |                                                         |
                         v                                                         v
         +-------------------------------+                         +-------------------------------+
         |     SECURE VAULT SUBSYSTEM    |                         |     HYBRID AI ORCHESTRATOR    |
         |  - Web Crypto AES-256-GCM     |                         |  - TaskRegistry               |
         |  - Argon2id Key Derivation    |                         |  - CapabilityResolver         |
         |  - Non-extractable CryptoKey  |                         |  - ConsentManager             |
         |  - In-Memory Inverted Index   |                         |  - State Machine Router       |
         |  - Dexie (IndexedDB) Storage  |                         +-------------------------------+
         +-------------------------------+                                         |
                         |                                                         |
         +---------------+---------------+                         +---------------+---------------+
         |                               |                         |                               |
         v                               v                         v                               v
+-----------------+             +-----------------+       +-----------------+             +-----------------+
|   Memory Store  |             |  Relationships  |       | Local Inference |             | Cloud Reasoning |
|  - Encrypted    |             |  - Versioned    |       |  (Chrome Prompt |             |  (Firebase AI   |
|    Records      |             |    Edges        |       |   API / Nano)   |             |   Logic SDK)    |
|  - Immutable    |             |  - Idea Trails  |       +-----------------+             +-----------------+
|    Versions     |             |  - Gems Engine  |                                                ^
+-----------------+             +-----------------+                                                |
         |                                                                                         |
         +-------------------------------> [ Private Context Capsule ] ----------------------------+
                                            - Digest Verification
                                            - Explicit User Gate
                                            - Zero Leakage
```

---

## Directory & Module Layout

```
mindvault/
├── docs/
│   ├── EXISTING_SOLUTION_AUDIT.md
│   ├── IMPLEMENTATION_MAP.md
│   ├── THREAT_MODEL.md
│   ├── KEY_MANAGEMENT.md
│   ├── SECURITY.md
│   ├── MEMORY_EVALUATION.md
│   ├── COMPETITIVE_REVIEW.md
│   └── DIFFERENTIATION_EVIDENCE.md
├── src/
│   ├── config/
│   │   ├── firebase.ts              # Firebase initialization, App Check, AI Logic setup
│   │   └── constants.ts             # Vault params, Argon2 cost settings, time-outs
│   ├── crypto/
│   │   ├── vault.ts                 # Envelope encryption, AES-GCM-256, key-wrapping
│   │   ├── kdf.ts                   # Argon2id derivation with Web Crypto PBKDF2/Argon2 options
│   │   ├── hashing.ts               # SHA-256 digests for capsules, quote hashes
│   │   └── recovery.ts              # Mnemonic / recovery phrase generation & verification
│   ├── db/
│   │   ├── schema.ts                # Dexie DB schema & encrypted entities
│   │   ├── database.ts              # Dexie instance and transactional lifecycle
│   │   └── memoryRepo.ts            # Encrypted CRUD & versioning
│   ├── search/
│   │   ├── indexer.ts               # In-memory tokenized full-text inverted index
│   │   └── bm25.ts                  # Lightweight BM25 scoring & quote extraction
│   ├── receipts/
│   │   ├── receiptGenerator.ts      # Quote matcher, offset calculation, hash check
│   │   ├── receiptValidator.ts      # Invariant checking: existing source, quote integrity
│   │   └── claimClassifier.ts       # Verbatim, interpretation, inference, conflict
│   ├── capsule/
│   │   ├── capsuleBuilder.ts        # Smallest useful excerpt extraction
│   │   ├── capsuleHasher.ts         # Deterministic canonical serialization & SHA-256
│   │   └── capsuleGuard.ts          # Pre-flight transmission verification
│   ├── ai/
│   │   ├── taskRegistry.ts          # Allowlist of tasks, input/output schemas
│   │   ├── capabilityResolver.ts    # Chrome Prompt API & Firebase on-device detection
│   │   ├── consentManager.ts        # Strict mode policies, user permissions
│   │   ├── localInference.ts        # ONLY_ON_DEVICE executor (Prompt API / AI Logic)
│   │   ├── cloudInference.ts        # ONLY_IN_CLOUD Firebase AI Logic executor
│   │   ├── hybridRouter.ts          # Central state machine orchestrator
│   │   └── outputValidator.ts       # Zod response validation & claim structuring
│   ├── trails/
│   │   ├── relationshipStore.ts     # Canonical directional/symmetric relationships
│   │   └── trailBuilder.ts          # Chronological and causal path traversal
│   ├── gems/
│   │   ├── gemsEngine.ts            # Contextual rediscovery & transparent ranker
│   │   └── feedbackStore.ts         # Snooze, dismiss, relevant user actions
│   ├── audit/
│   │   └── auditLogger.ts           # Tamper-evident execution history (privacy-safe)
│   ├── demo/
│   │   ├── studyflowDataset.ts      # Fictional deterministic dataset (10 memories)
│   │   └── demoRunner.ts            # Reproducible walkthrough driver & state reset
│   ├── ui/
│   │   ├── components/
│   │   │   ├── VaultUnlock.tsx       # Password / recovery phrase unlock modal
│   │   │   ├── SmartCapture.tsx      # Fast thought capture interface
│   │   │   ├── MemoryList.tsx        # Encrypted search & filter view
│   │   │   ├── MemoryDetail.tsx      # Version history & relationship viewer
│   │   │   ├── ReceiptViewer.tsx     # Verifiable claim inspector with quote highlight
│   │   │   ├── CapsuleModal.tsx      # Interactive context approval & payload diff
│   │   │   ├── IdeaTrailView.tsx     # Chronological thought connection trail
│   │   │   ├── ForgottenGems.tsx     # Manual contextual rediscovery panel
│   │   │   ├── PrivacyCenter.tsx     # Security status, audit log, model settings
│   │   │   ├── PreflightBadge.tsx    # Real-time hardware & on-device status
│   │   │   └── Header.tsx            # Navigation, lock button, online/offline status
│   │   ├── App.tsx                  # Root layout & state provider
│   │   └── main.tsx                 # Entry point with StrictMode and error boundary
│   └── types/
│       ├── memory.ts
│       ├── receipt.ts
│       ├── capsule.ts
│       ├── ai.ts
│       └── audit.ts
├── tests/
│   ├── fixtures/
│   │   ├── retrieval-evaluation.json
│   │   └── studyflow-seed.json
│   ├── unit/
│   │   ├── crypto.test.ts
│   │   ├── search.test.ts
│   │   ├── receipts.test.ts
│   │   ├── capsule.test.ts
│   │   └── router.test.ts
│   └── integration/
│       ├── memoryLifecycle.test.ts
│       ├── privacyConsent.test.ts
│       └── demoWorkflow.test.ts
├── package.json
├── vite.config.ts
├── vitest.config.ts
├── tailwind.config.cjs
├── tsconfig.json
└── README.md
```

---

## Technical Invariant Enforcement

1. **Vault Security**:
   - Master key is generated via `crypto.getRandomValues(32)`.
   - Data encryption uses AES-256-GCM with unique 96-bit IVs.
   - Master key is wrapped via KEK derived from user passphrase using Argon2id (with Web Crypto fallback if WebAssembly unavailable).
   - Unlocked key is imported non-extractable (`extractable: false`).
   - Inactivity auto-locks after configurable idle timeout (default 15 mins).

2. **Retrieval & Evidence (Memory Receipts)**:
   - Every claim is bound to explicit source `memoryId`, `memoryVersion`, `startOffset`, `endOffset`, and SHA-256 `quoteHash`.
   - Verification re-computes `SHA-256(sourceContent.slice(startOffset, endOffset))` and matches `quoteHash`.
   - Classification prevents hallucinated factuality: Verbatim, Source-Linked Interpretation, Inference, Conflicting, Insufficient.

3. **Consent & Context Capsules**:
   - Capsule data is deterministically JSON serialized (sorted keys) and hashed via SHA-256.
   - Transmission verify gate re-hashes immediately before dispatch. Any mismatch aborts with a security exception.

4. **Hybrid AI State Machine**:
   - `ONLY_ON_DEVICE` enforces genuine local prompt evaluation.
   - `ONLY_IN_CLOUD` is rejected unless explicit capsule approval exists.
   - Fallback is never automatic unless explicitly pre-authorized for the exact context.
