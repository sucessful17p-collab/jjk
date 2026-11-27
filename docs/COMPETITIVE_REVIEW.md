# MindVault V4 — Competitive Analysis & Feature Classification

## 1. Comparative Matrix

| Evaluation Dimension | Obsidian | Reflect | Mem.ai | Recall | MINDVAULT V4 | Classification |
|---|---|---|---|---|---|---|
| **Local-First Storage** | Plain Markdown files on disk | Cloud-synced client cache | Cloud-first web app | Cloud-first browser extension | Encrypted IndexedDB on device | **INTEGRATED** |
| **At-Rest Vault Encryption** | Optional plugin / Sync E2EE | Server-side / E2EE sync | Cloud database encryption | Cloud encryption | Envelope AES-256-GCM + Argon2id | **MEASURABLY DIFFERENT** |
| **In-Memory Zero Plaintext Index** | Plugins use local files | Plaintext in local web storage | Server vector DB | Server vector DB | Plaintext exists only in RAM when unlocked | **MEASURABLY DIFFERENT** |
| **AI Memory Retrieval** | Community AI plugins (API keys) | Cloud GPT integration | Cloud autonomous AI search | Cloud LLM summarization | Local Inverted BM25 + Hybrid AI | **INTEGRATED** |
| **Verifiable Memory Receipts** | Markdown footnotes (unverified) | Chat citations (unverified) | Chat citations (unverified) | Web URL links | Exact character offsets + SHA-256 quote hashes | **MEASURABLY DIFFERENT** |
| **Private Context Capsule** | Full prompt sent to API | Entire note context transmitted | Entire vault embedded in cloud | Entire page sent to cloud | Explicit modal review + deterministic SHA-256 digest lock | **MEASURABLY DIFFERENT** |
| **Hybrid On-Device Inference** | Third-party local Ollama | None (Cloud only) | None (Cloud only) | None (Cloud only) | Chrome Prompt API + Gemini Nano + Firebase Logic | **MEASURABLY DIFFERENT** |
| **Inference Source Provenance** | None | None | None | None | Transparent audit log with `InferenceSource` distinction | **MEASURABLY DIFFERENT** |
| **Conflict & Contradiction Resolution** | Manual user merging | None | Model hallucination risk | None | Side-by-side version comparison & explicit conflict tags | **INTEGRATED** |

---

## 2. Classification Definitions

- **COMMON:** Capabilities provided by established knowledge applications (e.g., Markdown editing, note tags, search bars).
- **INTEGRATED:** MINDVAULT unifies local-first persistence, relationship graphs, and AI workflows into one seamless desktop client without requiring 15 separate community plugins.
- **MEASURABLY DIFFERENT:** Proven engineering advantages verified by tests:
  1. *Memory Receipts:* Every quotation is verified via byte offsets and SHA-256 hashes against immutable note versions.
  2. *Private Context Capsule:* No silent transmission. Exact byte-level digest match asserted before cloud egress.
  3. *On-Device / Cloud Hybrid Architecture:* Transparent attribution of execution source (`SDK_REPORTED_ON_DEVICE` vs `SDK_REPORTED_IN_CLOUD`).
- **UNVERIFIED:** Future claims such as cross-platform mobile synchronization and automatic background agents are deferred to future releases.
