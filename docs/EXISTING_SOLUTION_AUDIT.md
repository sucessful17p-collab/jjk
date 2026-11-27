# MindVault V4 — Repository Audit

**Reviewed:** 2026-11-27
**Status:** Existing implementation inspected; targeted changes preserve its core product and architecture.

## Existing product and implementation

MindVault is an offline-first personal knowledge vault. The repository contains a React 18 / TypeScript / Vite client, a Dexie IndexedDB store, Web Crypto envelope encryption with Argon2id key derivation, an in-memory search index, immutable memory versions, source-linked receipts, idea trails, Forgotten Gems, a local audit log, and a StudyFlow demo. The app already has a private context capsule flow with explicit approval and a deterministic SHA-256 digest.

The existing test suite covers cryptography, search, receipts, capsule tampering, router behavior, memory lifecycle, and the StudyFlow retrieval workflow. These components and the product's local-first structure are retained.

## Findings addressed

1. **Cloud inference was not Firebase AI Logic.** The provider issued a direct Gemini REST request, then returned a hard-coded demo answer as if it were cloud inference when the request failed or was unconfigured. It now uses the official Firebase AI Logic Web SDK, reports success only for SDK-reported cloud execution, and returns configuration or request failures instead of simulating a cloud result.
2. **The approved digest did not cover the whole prompt.** Caller-provided input was appended to the outbound request independently of the capsule. The cloud provider now accepts the task type and builds the entire request from capsule purpose and approved excerpts only; it rechecks the capsule digest immediately before sending.
3. **App Check used a fabricated development token.** That provider is removed. Cloud use now requires a Firebase web app configuration, a reCAPTCHA Enterprise site key, and valid Firebase App Check. Localhost debugging uses Firebase's debug-token flow and must be registered in the Firebase console.
4. **On-device inference reporting and response validation were too permissive.** Firebase AI Logic's `ONLY_ON_DEVICE` mode is used when configured, so local inference cannot silently fall back to cloud. The current Chrome Prompt API is recognized with the legacy API retained as a compatibility path. Invalid model output now fails schema validation instead of being returned as success.
5. **Capture did not help users notice prior related thoughts.** Smart Capture now shows a short list of strong matches from the in-memory local index, with snippets and matched terms so users can decide whether a thought is new or part of an existing thread.

## Verified boundaries and limitations

- Vault capture, persistence, search, and offline processing remain independent of Firebase configuration.
- Cloud inference has not been exercised against a live Firebase project in this workspace; credentials, App Check registration, and project-side enforcement are deployment setup requirements.
- The post-update production-only `npm audit` could not be refreshed because network access was declined. `npm install` reported 3 advisories overall (1 moderate, 2 critical); the production/development split remains unverified.
- The repository contains Firestore rules, but no Firebase Authentication or cloud-sync implementation. The rules alone do not provide synchronization.
- The deterministic offline processor is a lightweight fallback, not a generative model. Its returned model identifier makes that distinction visible.
- Build and automated test results are recorded in the project change summary; a live browser/device Prompt API test requires a supported Chrome environment and available Gemini Nano model.
