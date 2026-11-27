# MindVault V4 — Guided Demonstration Script

**Audience:** Technical evaluators, hackathon judges, security auditors  
**Goal:** Prove the central MINDVAULT promise in a reproducible 5-minute walkthrough.

---

## Step 1: Initialize Vault & Offline Verification
1. Open the application at `http://localhost:5173`.
2. Notice the **Offline Mode** and **Hardware Readiness** badges in the header.
3. Click **Initialize Secure Vault** with password `MasterPass123!`.
4. Observe the generated 12-word recovery seed. Confirm backup.
5. Enter the vault. Plaintext is only present in volatile RAM.

---

## Step 2: Seed Deterministic StudyFlow Dataset
1. Navigate to the **Demo Suite** tab.
2. Click **Reset & Seed StudyFlow (10 Memories)**.

3. Observe progress indicators as 10 memories and verified relationships are envelope-encrypted with AES-256-GCM and indexed into memory.
3. Observe progress indicators as 10 memories and verified relationships are envelope-encrypted with AES-256-GCM and indexed into memory.
4. Return to **Smart Capture** and begin a thought related to one seeded memory. Inspect the local related-thought matches, snippets, and matched terms before saving.

## Exam-prep continuity and offline proof

1. On Capture, show **StudyFlow · exam-prep students**, **Where was I?**, and the source-excerpt recall card. These read only unlocked local memories.
2. Use **Study Tools (Local)** to summarize a note and extract explicit next steps; the inspector labels the actual source as an on-device model or the deterministic offline helper.
3. Turn on airplane mode in the operating system, then capture a note and run the local tools again. The network badge should show offline while the encrypted local workflow remains available. This proves offline capture and local processing for that device; it does not prove Firebase cloud availability.
4. For a long note, show the deferred review queue. Restore connectivity, open it in Context Capsule, select excerpts, and review/approve them before cloud synthesis. Do not imply queue items are transmitted automatically.
5. In Privacy & Audit, show the ciphertext-only sync control and its Firebase/App Check prerequisites. Do not claim live sync or attestation unless the configured project has actually accepted a real request.

---

## Step 3: Verifiable Memory Receipts (Provenance vs Truth)
1. Navigate to the **Receipts & Recall** tab.
2. Click **Run Live Retrieval Benchmark (6 Tests)** to execute the verified benchmark scorecard directly in the browser:
   - Observe $100\%$ Precision@3, $100\%$ Recall@3, and $1.00$ MRR.
3. Enter the prompt:
   `What is the key management design for envelope encryption?`
4. Click **Recall & Verify**.
5. Observe:
   - Structured claim with green **VERBATIM QUOTE** badge.
   - Click the evidence card to open the **Exact Substring Verification Inspector**.
   - Inspect the character offsets: `[23, 109]` and verified `SHA-256` quote hash.
   - Contrast with generative LLM citations: zero hallucinated wording.

---

## Step 4: Contradiction Detection & Side-by-Side Visibility
1. In **Receipts & Recall**, enter:  
   `Do we automatically upload all study notes to public cloud Firebase storage?`
2. Observe the red **CONFLICT DETECTED** badge.
3. Notice that both the zero-knowledge privacy mandate and marketing proposal are displayed side-by-side with original timestamps, without silent deletion or automatic bias.

---

## Step 5: Private Context Capsule & Tamper Guard
1. Navigate to the **Context Capsule** tab.
2. Click **Construct Context Preview**.
3. Inspect the candidate excerpts leaving the device and the purpose statement.
4. Prune one excerpt by clicking the trash icon. Observe that the **SHA-256 Payload Digest** recalculates deterministically.
5. Click **Approve Exact Excerpts & Lock Hash**.
6. Check **Simulate Post-Approval Payload Modification**.
7. Click **Transmit Approved Capsule to Cloud AI**.
8. Observe the security exception: `CapsuleGuard` halts execution immediately because the transmitting payload hash does not match the approved digest.
9. Uncheck the tamper simulation and execute via Firebase AI Logic. This final call requires a configured Firebase web app, reCAPTCHA Enterprise App Check, and Firebase AI Logic enabled for the project. Without those settings, MindVault fails closed with a setup error; it does not show a simulated cloud response.

---

## Step 6: Source-Linked Idea Trails
1. Navigate to the **Idea Trails** tab.
2. Select focal origin: `Zero-Knowledge Offline Privacy Mandate`.
3. View the chronological development:
   - Root origin note
   - Derived note: `Argon2id Envelope Encryption Key Architecture`
   - Active conflict edge: `Contradictory Note on Cloud Sync Requirements`
4. Demonstrate creating a user-confirmed relationship.

---

## Step 7: Contextual Rediscovery (Forgotten Gems)
1. Navigate to the **Forgotten Gems** tab.
2. Select active context: `Argon2id Envelope Encryption Key Architecture`.
3. Click **Find Older Ideas Relevant Here**.
4. Observe the transparent explanation tag:
   `💡 Why suggested: Direct graph relationship · Shared tags (crypto, security) · Created 16 days ago`.
5. Click **Use This** to record user feedback.

---

## Step 8: Privacy Center & Audit Verification
1. Navigate to the **Privacy & Audit** tab.
2. Review the cryptographic parameters: AES-256-GCM, Argon2id, Non-extractable CryptoKey.
3. Inspect the **Inference Audit History** table:
   - Verifies explicit source distinction: `STRICT_ROUTE_SUCCESS` vs `SDK_REPORTED_IN_CLOUD`.
   - Confirms that zero memory bodies, passwords, or raw prompts were persisted in audit logs.
4. Click **Lock Vault** in the header.
5. Observe that decrypted memory state is wiped from memory, proving zero plaintext persistence.
