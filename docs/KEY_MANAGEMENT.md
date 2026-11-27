# MindVault V4 — Cryptographic Key Management Lifecycle

## 1. Key Hierarchy Architecture (Envelope Encryption)

MindVault implements a multi-tier envelope encryption architecture:

```
+--------------------------------------------------------------+
|                     User Passphrase                          |
+--------------------------------------------------------------+
                               |
                               | (Argon2id KDF + 16-byte Salt)
                               v
+--------------------------------------------------------------+
|             Key-Encryption Key (KEK) (256-bit)               |
+--------------------------------------------------------------+
                               |
                               | (AES-KW or AES-GCM Key Wrap)
                               v
+--------------------------------------------------------------+
|             Wrapped Data-Encryption Key (WDEK)               |
|                   [Stored in IndexedDB]                      |
+--------------------------------------------------------------+
                               |
                               | Unwrapped at runtime into:
                               v
+--------------------------------------------------------------+
|      Data-Encryption Key (DEK) (AES-256-GCM)                 |
|       - extractable: false                                   |
|       - Scoped to active unlocked session                    |
+--------------------------------------------------------------+
        |                              |
        | Encrypt Record 1             | Encrypt Record 2
        v (Unique 96-bit IV_1)         v (Unique 96-bit IV_2)
 [Ciphertext_1 + AuthTag_1]     [Ciphertext_2 + AuthTag_2]
```

---

## 2. Cryptographic Specifications

- **DEK Generation:** `crypto.getRandomValues(new Uint8Array(32))` generating a true 256-bit cryptographically secure symmetric key.
- **KDF Algorithm:** Argon2id (RFC 9106 recommended hybrid mode resistant to GPU and side-channel attacks).
  - *Memory Cost ($m$):* 65,536 KiB (64 MiB)
  - *Time Cost ($t$):* 3 iterations
  - *Parallelism ($p$):* 4 threads
  - *Salt Length:* 16 bytes (128 bits) randomly generated per vault initialization.
- **Record Encryption:** AES-GCM (NIST SP 800-38D).
  - Key size: 256 bits.
  - Initialization Vector (IV): 12 bytes (96 bits), freshly generated via `crypto.getRandomValues` on every write.
  - Authentication Tag: 128 bits.

---

## 3. Vault Initialization & Key Wrapping

1. The user creates a master passphrase or initializes a vault.
2. A 24-word recovery phrase (BIP-39 style mnemonic) is generated deterministically from an entropy seed as an offline fallback.
3. A random 16-byte salt is generated.
4. KEK is derived via Argon2id.
5. DEK (32 random bytes) is generated.
6. DEK is wrapped using AES-GCM with a dedicated 96-bit IV and KEK.
7. Vault metadata is persisted in `VaultMeta` store:
   ```json
   {
     "id": "vault-primary",
     "version": 4,
     "kdfAlgorithm": "Argon2id",
     "kdfParams": { "iterations": 3, "memory": 65536, "parallelism": 4 },
     "salt": "base64...",
     "wrappedKey": "base64...",
     "wrapIv": "base64...",
     "recoveryHash": "sha256...",
     "createdAt": 1732669200000
   }
   ```

---

## 4. Vault Unlocking & Memory Zeroization

1. User enters passphrase.
2. KEK is derived using stored `salt` and `kdfParams`.
3. `wrappedKey` is decrypted with KEK.
4. If decryption succeeds, the raw 32 bytes are imported via `crypto.subtle.importKey('raw', rawBytes, 'AES-GCM', false, ['encrypt', 'decrypt'])`.
   - **Crucial:** `extractable` is set to `false`. Browser JavaScript cannot read the raw key bytes once imported.
5. Raw byte buffers are overwritten with zeros (`Uint8Array.fill(0)`).
6. Inverted search index is built in-memory.

---

## 5. Locking & Key Eviction

Locking occurs under three circumstances:
1. **Explicit User Action:** Clicking the "Lock Vault" button in the header.
2. **Inactivity Timeout:** 15 minutes of idle time without user interaction.
3. **Session Termination / Tab Close:** Volatile state is automatically reclaimed.

Upon locking:
- The in-memory `CryptoKey` reference is set to `null`.
- The in-memory memory cache and inverted search index are cleared.
- React state clears all decrypted memories.
