# MINDVAULT V4
> **"Your thoughts deserve more than a forgotten notebook."**  
> *The Personal Knowledge Continuity System: Private, Offline-First, Verifiable.*

---

## 🌟 The Core Promise

People continuously generate valuable thoughts—personal ideas, study notes, research discoveries, project concepts, and critical decisions. In traditional tools, these thoughts become scattered and forgotten.

**MINDVAULT** transforms them into an interconnected, searchable, verifiable personal knowledge continuity system.

- **Local Memory:** User knowledge is preserved on-device in IndexedDB using envelope **AES-256-GCM** encryption with an **Argon2id**-derived KEK.
- **Local AI:** Genuine supported on-device inference using **Chrome Desktop Prompt API (Gemini Nano)** for summarization, tag extraction, and title suggestions with zero cloud egress.
- **Memory Receipts:** Separates provenance from generative truth. Every AI claim is bound to verifiable character offsets and SHA-256 quote hashes against immutable note versions.
- **Private Context Capsule:** Users retain absolute veto power. No memory is sent to cloud AI without explicit excerpt review and deterministic SHA-256 payload locking.
- **Firebase AI Logic:** Cloud reasoning with production **App Check** attestation and execution-source transparency.

---

## 🚀 Quick Start

### 1. Requirements
- Node.js $\ge 20$ (Tested on v24.21.0, npm 11.19.0)
- Google Chrome Desktop (v128+ recommended for on-device Prompt API)

### 2. Installation & Test Suite
```bash
# Install dependencies
npm install

# Run 27 automated unit and integration tests
npm test

# Build production bundle
npm run build

# Start local development server
npm run dev
```

---

## 🏛️ Architecture & Verification Standards

```
                                +--------------------------------------------+
                                |             MINDVAULT CLIENT               |
                                |     (React 18 + TypeScript + Vite)         |
                                +--------------------------------------------+
                                                      |
                         +----------------------------+----------------------------+
                         |                                                         |
                         v                                                         v
         +-------------------------------+                         +-------------------------------+
         |     SECURE VAULT SUBSYSTEM    |                         |     HYBRID AI ORCHESTRATOR    |
         |  - Web Crypto AES-256-GCM     |                         |  - TaskRegistry (Zod schemas) |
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
                                            - SHA-256 Digest Lock
                                            - Explicit User Gate
                                            - Pre-Flight Tamper Guard
```

---

## 🧪 Verified Demonstration Suite (StudyFlow)

MINDVAULT includes a deterministic, fictional demonstration dataset called **StudyFlow** (10 memories spanning product vision, zero-knowledge mandates, Prompt API benchmarks, architectural contradictions, and milestones).

### Guided 1-Click Scenarios:
1. **Offline Thought Capture:** Capture an idea offline. AES-256-GCM encrypted with unique 96-bit IV before saving to IndexedDB.
2. **Memory Receipts:** Ask: *"What is the key management design for envelope encryption?"* Inspect exact byte offsets and SHA-256 quote hash.
3. **Contradiction Detection:** Search cloud sync proposal. Observe that the `CONTRADICTS` edge alerts the user to conflicting earlier decisions without silent overwrites.
4. **Private Context Capsule:** Construct Context Preview for cloud reasoning. Prune excerpts and inspect the locked SHA-256 digest.
5. **Tamper Guard Verification:** Toggle simulated post-approval modification. Observe that `CapsuleGuard` detects the hash mismatch and halts transmission.
6. **Idea Trails:** Trace the chronological development of Zero-Knowledge requirements from origin to modern key architecture.
7. **Forgotten Gems:** Contextual rediscovery without noisy automation. Select a note and query older relevant thoughts with transparent explainable signals.
8. **Privacy Center & Audit:** Inspect real execution metadata distinguishing `SDK_REPORTED_ON_DEVICE` from `SDK_REPORTED_IN_CLOUD`.

---

## 📚 Complete Project Documentation

- [Repository Audit](file:///c:/Users/ACER/Downloads/8/docs/EXISTING_SOLUTION_AUDIT.md)
- [Implementation Map](file:///c:/Users/ACER/Downloads/8/docs/IMPLEMENTATION_MAP.md)
- [Threat Model & Security](file:///c:/Users/ACER/Downloads/8/docs/THREAT_MODEL.md)
- [Cryptographic Key Management](file:///c:/Users/ACER/Downloads/8/docs/KEY_MANAGEMENT.md)
- [Application Security Architecture](file:///c:/Users/ACER/Downloads/8/docs/SECURITY.md)
- [Memory Retrieval Benchmark](file:///c:/Users/ACER/Downloads/8/docs/MEMORY_EVALUATION.md)
- [Competitive Differentiation Review](file:///c:/Users/ACER/Downloads/8/docs/COMPETITIVE_REVIEW.md)
- [Differentiation Evidence](file:///c:/Users/ACER/Downloads/8/docs/DIFFERENTIATION_EVIDENCE.md)
- [Firebase Setup & App Check](file:///c:/Users/ACER/Downloads/8/docs/FIREBASE_SETUP.md)
- [Demonstration Script](file:///c:/Users/ACER/Downloads/8/docs/DEMO_SCRIPT.md)

---

## 📄 License

Licensed under the Apache License, Version 2.0. See [LICENSE](file:///c:/Users/ACER/Downloads/8/LICENSE) for details.
