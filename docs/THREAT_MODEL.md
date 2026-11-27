# MindVault V4 — Threat Model & Security Posture

**System Classification:** Offline-First Zero-Knowledge Personal Memory Architecture  
**Standards Compliance:** OWASP ASVS v4.0, NIST SP 800-132, Web Cryptography Specification  

---

## 1. Assets to Protect

1. **Memory Records:** Personal thoughts, research discoveries, confidential project concepts, and questions.
2. **Data-Encryption Keys (DEK):** Symmetric 256-bit AES-GCM keys used to encrypt raw memory payloads.
3. **Key-Encryption Keys (KEK):** Derived key material derived from the master passphrase via Argon2id.
4. **Context Capsule Drafts:** Candidate excerpts selected for AI reasoning before user review.
5. **Private In-Memory Search Index:** Inverted index mapping sensitive terms to memory identifiers.
6. **Provenance Receipts:** Cryptographic evidence hashes linking synthesized statements to source content.

---

## 2. Threat Actors & Threat Scenarios

### Threat 1: Casual / Unauthorized Local Access (Offline / Shared Device)
- **Vector:** An adversary inspects IndexedDB files via browser developer tools or directly reads SQLite/LevelDB browser storage files from disk.
- **Mitigation:** Zero plaintext persistence. Every memory title, body, and tag is encrypted with AES-256-GCM. Unencrypted records never exist on persistent disk storage.

### Threat 2: Password Guessing / Dictionary Attacks on Vault
- **Vector:** Offline brute-force attack against the encrypted DEK and stored salt.
- **Mitigation:** Argon2id Key Derivation Function (KDF) parameterized according to OWASP recommendations: Memory cost $\ge 64\text{ MB}$, time cost $\ge 3$ iterations, parallelism $= 4$. A random 128-bit salt is generated via `crypto.getRandomValues`.

### Threat 3: Unapproved Cloud Data Transmission (Silent Exfiltration)
- **Vector:** An AI system or third-party logic silently passes all notes or contextual data to a cloud API behind the user's back.
- **Mitigation:** Private Context Capsule protocol. Cloud calls require explicit user approval of the purpose and excerpts. The outgoing request is rebuilt only from the capsule purpose and selected excerpts, which are covered by its SHA-256 digest; the provider rechecks that digest immediately before transmission.

### Threat 4: Data Tampering & Ciphertext Bit-Flipping
- **Vector:** Modifying encrypted blobs in IndexedDB to corrupt or forge decrypted records.
- **Mitigation:** Authenticated encryption with AES-256-GCM. Any modification to ciphertext or authentication tag causes a cryptographic authentication failure during decryption.

### Threat 5: Memory Leakage & Residual State in Browser
- **Vector:** Plaintext or keys remaining in JavaScript heaps after locking.
- **Mitigation:** Data-encryption keys are imported as non-extractable `CryptoKey` objects (`extractable: false`). The in-memory cache and inverted search index are wiped immediately upon vault lock. Automatic idle timer locks the vault after 15 minutes of inactivity.

---

## 3. Explicit Documented Limitations

The following threat boundaries are documented honestly per Section 06:

1. **Compromised Operating System / Kernel Keyloggers:** If malware with root/administrator access or a hardware keylogger is installed on the host OS, passphrase entry or screen contents can be intercepted during an active session.
2. **Malicious Browser Extensions:** Browser extensions with elevated permissions (`<all_urls>`, debugger, or DOM access) could observe rendered DOM content while the vault is actively unlocked. Users are instructed to use a dedicated Chrome profile without untrusted extensions.
3. **Process Memory Forensics:** JavaScript garbage collection does not provide deterministic memory zeroization for primitive strings. While `CryptoKey` handles avoid exposing raw key bytes, transient strings may persist until garbage-collected by V8.
4. **Cloud Provider Retention:** Once the user explicitly approves and sends a Context Capsule to Firebase / cloud Gemini, that specific approved payload is governed by the cloud provider's API policies. Revoking future consent cannot recall previously transmitted bytes.
5. **Firebase Setup:** Cloud inference requires a configured Firebase web app and valid App Check attestation. MindVault does not use a fabricated token or return a simulated response as cloud execution. This repository does not currently implement Firebase Authentication or cloud synchronization.

---

## 4. Security Invariants Checklist

- [x] Zero plaintext records in IndexedDB or localStorage.
- [x] Unique 96-bit IV generated for every AES-GCM encryption operation.
- [x] Argon2id KDF with versioned parameters for seamless migration.
- [x] Non-extractable CryptoKey handles in browser runtime.
- [x] Canonical payload hashing for Context Capsules.
- [x] Zero outbound network calls for local AI tasks.
- [x] Transactional cascade on memory deletion (edges, cache, receipts).
