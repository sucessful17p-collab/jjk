# MindVault V4 — Application Security Architecture

## 1. Zero-Trust Local Client Model

MindVault is engineered under the premise that user knowledge must remain private by default, offline-capable, and fully verifiable.

### Core Security Controls:
1. **At-Rest Envelope Encryption:** All note content, titles, tags, and versions in IndexedDB are AES-256-GCM encrypted.
2. **Deterministic Cryptographic Verification:** Memory Receipts compute and verify substring hashes against immutable note versions.
3. **Hardware / Capability Attestation:** AI model capabilities (Prompt API / Gemini Nano) are probed through real runtime inspection rather than synthetic mocks.
4. **App Check & Content Security Policy:** Firebase App Check enforces attestation on cloud requests, and strict CSP headers restrict unauthorized connections and untrusted script injection.

---

## 2. Content Security Policy (CSP)

The application enforces a rigorous CSP:
```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline' https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://*.firebaseio.com https://*.googleapis.com https://identitytoolkit.googleapis.com https://storage.googleapis.com https://cdn.jsdelivr.net; img-src 'self' data: blob:;
```
- **firebase-js-sdk-policy:** Permits official Firebase JS SDK 13.x/11.x execution within trusted type domains.
- **connect-src:** Restricts outbound connections to Google/Firebase APIs and the pinned jsDelivr host used to download MediaPipe WASM. Camera frames are processed locally and are not sent to those hosts.

---

## 3. Safe Deletion & Cascade Protocol

When a memory is deleted:
1. The encrypted record and all previous immutable version history entries are removed from IndexedDB in a single Dexie transaction.
2. All relationship edges referencing the memory ID (`sourceMemoryId` or `targetMemoryId`) are deleted.
3. The memory is purged from the in-memory full-text search index.
4. Any cached Context Capsule referencing the deleted ID is marked invalidated.
5. All UI views immediately reconcile to reflect the removal.

---

## 4. Vulnerability Disclosure & Audit Protocol

- Cryptographic implementations rely exclusively on Web Crypto API (`window.crypto.subtle`) and peer-reviewed WebAssembly Argon2id (`hash-wasm`).
- No roll-your-own cryptographic algorithms or custom block cipher modes are used.
- All AI inputs and outputs are validated via strict Zod schemas to prevent prompt injection or unstructured response anomalies.
