# MINDVAULT V4
> **"Your thoughts deserve more than a forgotten notebook."**  
> *The Personal Knowledge Continuity System: Private, Offline-First, Verifiable.*

---

## 🌟 The Core Promise

People continuously generate valuable thoughts—personal ideas, study notes, research discoveries, project concepts, and critical decisions. In traditional tools, these thoughts become scattered and forgotten.

**MINDVAULT** transforms them into an interconnected, searchable, verifiable personal knowledge continuity system.

- **Local Memory:** User knowledge is preserved on-device in IndexedDB using envelope **AES-256-GCM** encryption with an **Argon2id**-derived KEK.
- **Local AI:** Firebase AI Logic `ONLY_ON_DEVICE` inference (Chrome Desktop 139+) when configured, with strict no-cloud Chrome Prompt API and deterministic offline fallbacks. The fallback labels do not imply Firebase AI Logic or a specific Gemini Nano version ran; cloud fallback is never implicit.
- **Memory Receipts:** Separates provenance from generative truth. Every AI claim is bound to verifiable character offsets and SHA-256 quote hashes against immutable note versions.
- **Private Context Capsule:** Users retain absolute veto power. No memory is sent to cloud AI without explicit excerpt review and deterministic SHA-256 payload locking.
- **Firebase AI Logic:** Official Firebase AI Logic Web SDK for cloud reasoning. Cloud requests fail closed unless Firebase and App Check are configured; responses are accepted only when the SDK reports cloud execution.
- **Thought Continuity:** While capturing a note, MindVault surfaces a few strong local matches with the exact shared terms and excerpt, helping users reconnect an idea before saving it again.
- **Exam-prep continuity (StudyFlow):** “Where was I?” resumes the latest study trail; local source-excerpt recall cards, note summaries, tags, and explicitly stated action items work offline. Phrase-overlap decision drift is tentative and requires user confirmation.
- **Privacy-aware routing:** Credential-, health-, and journal-like text is conservatively restricted to local processing. Long-note routing uses a Remote Config threshold with an 8,000-character local default. Cloud reasoning still requires a reviewed capsule and real App Check; an offline queue never sends automatically.
- **Hybrid inspector:** Capture helpers report Firebase/Chrome on-device model, cloud model, or deterministic offline helper, with elapsed time and route reason. Details are also recorded in the local audit log.
- **Deferred cloud review:** Long notes are queued locally by ID and become reviewable when online. The user opens Context Capsule, reviews excerpts, and explicitly approves before a cloud request.
- **Encrypted Firebase sync:** Optional Google sign-in syncs ciphertext records and passphrase-wrapped vault metadata to the authenticated user's Firestore path. Devices must share the same vault key (restore the same encrypted backup first); deletion tombstones and relationship links are not synced yet. Firebase Auth, Firestore, and registered App Check must be enabled in the project.

---

## 🚀 Quick Start

### 1. Requirements
- Node.js $\ge 20$ (Tested on v24.21.0, npm 11.19.0)
- Google Chrome Desktop v139+ for Firebase AI Logic on-device inference. Other environments use the disclosed offline rule processor.
- Android Studio, JDK 21, and Android SDK Platform 35+ for the Android target. Local on-device inference requires Android 8.0 (API 26+) and a compatible device with Firebase AI Logic on-device runtime support.
- iOS is not included yet. Android uses Firebase's preview model category; runtime reports the selected model and support is not guaranteed to be Gemini Nano 4 or available on every device.

### 2. Installation & Test Suite
```bash
# Install dependencies
npm install

# Run automated unit and integration tests
npm test

# Build production bundle
npm run build

# Start local development server
npm run dev
```

To configure Firebase services, copy `.env.example` to `.env.local`, fill in your Firebase web app and reCAPTCHA Enterprise site key, then follow [Firebase Setup & App Check](docs/FIREBASE_SETUP.md). Environment variables only indicate configuration presence; they do not prove App Check registration, service enablement, or successful live requests.

### Android build and run

Register a separate Android app in the same Firebase project using package name `com.mindvault.app`, download `google-services.json` into `android/app/` (it is ignored by Git), enable Firebase AI Logic, and register/enforce Android App Check with Play Integrity. Then connect a device or start an emulator in Android Studio:

```bash
npm run android:sync  # build web app and sync Capacitor assets/plugins
npm run android:open  # open native project in Android Studio
# Or, with Android SDK/device configured:
npm run android:run
```

The native bridge uses Firebase AI Logic `ONLY_ON_DEVICE` locally and `ONLY_IN_CLOUD` for explicitly approved capsule requests. Capsule status and SHA-256 digest are rechecked natively; if the local model is unavailable, MindVault falls back only to its local processor. See [Android Firebase setup](docs/FIREBASE_SETUP.md#7-android-app) for setup and limits.

### Install on a phone or tablet

For a fast install, open the HTTPS MindVault site on the device and use **Install on this device** or the browser menu’s **Install app / Add to Home screen** action. The installable web app caches its application shell; the first visit and external model downloads still need network access. For the native Android app, each push to `master` builds a `mindvault-android-debug` APK artifact in GitHub Actions; download the artifact ZIP and install the APK on Android. See [Android and device installation](docs/ANDROID_INSTALL.md). The APK is a debug build for testing, not a Play Store release.

The **Runtime Readiness & Verification** panel runs a harmless `ONLY_ON_DEVICE` probe and counts it as Firebase on-device verified only when Firebase AI Logic reports `on_device`. Browser Prompt API and offline processor results are shown as local fallbacks, not Firebase proof. The panel never sends a cloud test request; use a user-approved Context Capsule to exercise the live cloud route, and treat a present App Check key as configuration only until Firebase attestation and enforcement are verified.

---

## 🏛️ Architecture & Verification Standards

## Hybrid Trust Panel

MindVault answers from your unlocked notes locally first and shows exact source receipts before offering any cloud comparison. A second opinion requires a user-reviewed, redacted excerpt capsule, a locked SHA-256 digest, CapsuleGuard validation, and real Firebase App Check; each cloud claim is verified against only the excerpt that was approved. The Hybrid Ledger reports observed SDK routes, latency, and measured capsule payload bytes so users can see what stayed on-device and what left it.

## Sign Bridge

Sign Bridge is an experimental, user-controlled communication aid: recognize isolated ASL words locally or record a silent clip, review the resulting text, and approve a separate capsule before Firebase AI Logic sends the query to Gemini and Google Search. Gemini's text answer can be read aloud using the device's built-in speech voice; this is local text-to-speech, not Gemini-generated audio. The recognizer does not translate full sign-language grammar, and MindVault does not generate signed responses or sign-language video.

## Chrome hands-free page layer

Build the Manifest V3 extension with `npm run build:chrome-extension`, then load `browser-capture/extension-build` from `chrome://extensions` using **Developer mode → Load unpacked**. Do not load the `browser-capture` source folder: its side-panel page is not bundled for Chrome. Click the extension icon on a regular web page, open **Hands-free page layer**, connect that tab, select a page tool, and explicitly start the camera. The extension supports pointer control, pinch selection, locally rendered freehand ink, lines, rectangles, ellipses and arrows, two-finger scrolling, and a confirmed circle-to-search flow for ordinary page text. Optional Smart Ink locally straightens likely lines and regularizes clear circles and rectangles; it can also convert confident one-stroke uppercase A–Z matches into clean text. Draw each character in one continuous pinch stroke; ambiguous marks remain freehand. You can teach it up to three examples of letters you commonly write poorly; those normalized stroke samples are saved in Chrome extension storage on this browser only. This is not cursive or multi-stroke recognition. Pen color, stroke width, and pinch sensitivity can be adjusted before starting the camera. Camera frames and landmark inference stay in the side panel; the page receives pointer/tool actions, and circle search reads only the word under its detected center before asking you to confirm a Google search. After reloading or updating the extension, reload the webpage and reconnect it so the current content script is installed. Chrome's own interface, protected pages such as `chrome://`, and unrelated desktop apps are outside extension access. Android provides a separate APK accessibility-service path for cursor, taps, and swipes; camera tracking may pause when MindVault is backgrounded, so keep it visible or use split screen.

The extension's **Open Sign Bridge** entry opens MindVault's hosted Sign Bridge. Its isolated ASL words are recognized on-device and accumulated as editable text. The recognized query goes to Firebase AI Logic/Gemini only after the signer reviews and approves the exact query capsule in MindVault; raw camera frames are not sent by this flow, and App Check is not bypassed. This is an isolated-sign vocabulary recognizer, not a full ASL grammar translator.

## Firewall Jutsu

Firewall Jutsu lives in **Access & Hands-free**, alongside the existing optional camera controls. It recognizes a held Namaste → two-index-finger → Namaste sequence with local MediaPipe hand landmarks, then checks for pursed lips plus a microphone breath signal before showing its animated fire screen. Users can save local landmark templates for both poses to calibrate camera framing and hand shape; these small numeric templates stay in browser storage and do not retrain MediaPipe or upload video. Camera and microphone access remain opt-in. Its demo code (`1234`) only dismisses the visual overlay and is not a security boundary; lock the vault to protect encrypted memories.

```mermaid
flowchart LR
  Q[Question] --> L[Local retrieval and answer]
  L --> R[Receipt verifier: offsets and quote hashes]
  L --> C{User asks for second opinion?}
  C -- No --> O[Show local answer and receipts]
  C -- Yes --> X[Review and redact excerpts]
  X --> D[Lock SHA-256 capsule digest]
  D --> G[CapsuleGuard and local-only checks]
  G --> A[Firebase App Check]
  A --> F[Firebase AI Logic cloud]
  F --> V[Zod schema + verify claims against approved excerpts]
  V --> O
```

Cloud source attribution uses only Firebase AI Logic's reported `inferenceSource`; browser Prompt API and deterministic offline results are labeled without claiming Firebase SDK attribution. See [Firebase's hybrid web configuration](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options), [Android hybrid setup](https://firebase.google.com/docs/ai-logic/hybrid/android/get-started), and the two-minute-thirty-second [demo script](docs/DEMO_SCRIPT.md).

## Accessibility and hands-free control

The **Access & Hands-free** tab adds adjustable text size, high contrast, reduced motion, and a choice of face or hand pointer for people who have difficulty using a mouse. Face mode maps nose movement to the pointer and uses a 1.4-second dwell to activate controls; hand mode maps the index fingertip, uses a thumb-index pinch to select, scrolls with two raised fingers, and zooms when two index fingertips move apart or together. Scroll and zoom gestures are optional and zoom is bounded to 80–150%. Both trackers run MediaPipe locally after the user explicitly starts the camera; frames are not recorded or uploaded, and a visible preview includes an always-available stop button. The first activation downloads the pinned MediaPipe WASM runtime and selected model from Google-hosted endpoints; camera access requires browser permission and HTTPS or localhost. Tracking is a convenience aid rather than a medical device, and keyboard/switch access remains available.

**Focused Web Capture** lets Chrome users save a deliberately highlighted passage with its page URL, title, capture time, and their reason for keeping it. The lightweight Manifest V3 companion runs only on toolbar click, stages the excerpt in the clipboard, and MindVault imports it only after a separate user action; local-only summary and tag suggestions preserve the original quote as evidence. Set it up with [Focused Web Capture](docs/FOCUSED_WEB_CAPTURE.md); it does not monitor browsing or transmit page content to cloud.

### Study Desk

Open **Study Desk** from the extension popup to review captures, schedule local flashcards, practice questions, summarize passages, read captures aloud, and run a focus timer. The offline Study Coach includes deterministic worked steps for linear and quadratic equations, 2×2/3×3 determinants, compatible matrix addition/multiplication, small augmented linear systems, and one constant-coefficient first-order ODE form; unsupported problems fall back only to an available on-device model and are never silently sent to cloud AI. The PDF reader opens files locally (up to 50 MB), can index searchable text from PDFs up to 1,000 pages, and saves selected text as a source; scanned image-only pages need OCR, which is not included. Citation drafts accept author, publication date, and publisher details supplied by the user, while Markdown and Anki CSV exports are downloaded locally (Notion import remains a user-initiated Markdown import).

### Hybrid Trust boundaries

- Cloud second opinion is disabled when Firebase configuration/App Check site key are absent, and errors from project-side App Check enforcement are presented as setup blockers.
- Notes marked local-only (or containing sensitive indicators) cannot enter a cloud capsule. Detection is conservative heuristic assistance; users can explicitly mark any note local-only.
- The ledger counts successful SDK-reported model calls and successful cloud capsule payloads recorded in local audit events. Payload bytes are UTF-8 JSON bytes before network transport, not transport overhead. Clearing the audit log clears historical ledger evidence.
- Demo/StudyFlow memories are visibly labeled in the ledger so seeded fictional data is not mistaken for personal usage.

### Architecture & Verification Standards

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
