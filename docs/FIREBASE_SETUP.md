# MindVault V4 — Firebase Setup & App Check Guide

## 1. Firebase Project Configuration

MindVault integrates with **Firebase AI Logic**, **Remote Config**, optional **Firebase Authentication + Cloud Firestore ciphertext sync**, and **Firebase App Check**. Real inference and sync require a registered web app and enabled project services.

### Environment Variables (.env.local):
Create a `.env.local` file in the root directory:
```bash
VITE_FIREBASE_API_KEY="your-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-app.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-app.appspot.com"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_RECAPTCHA_SITE_KEY="your-recaptcha-enterprise-key"
```
Cloud reasoning fails closed until these values and a registered Firebase web app are configured. Local capture, search, and the offline rule processor do not require Firebase configuration.

---

## 2. Firebase App Check Attestation

Firebase AI Logic App Check enforcement became mandatory on November 2, 2026.

1. **Console Enrollment:**
   - In the [Firebase Console](https://console.firebase.google.com/), navigate to **Build > App Check**.
   - Register your web app with **reCAPTCHA Enterprise** and configure the site key in `VITE_RECAPTCHA_SITE_KEY`.
2. **Local Development Attestation:**
   - For localhost development, set `VITE_FIREBASE_APPCHECK_DEBUG=true`. The Firebase SDK debug provider prints a token; register that token in Firebase Console. Never ship this setting in a production build.
   - MindVault does not mint placeholder App Check tokens. Missing or invalid attestation prevents cloud reasoning.

---

## 3. Firestore Security Rules Deployment

MindVault's optional encrypted sync uses Google sign-in and Firestore. Enable Google as an Auth provider, enable Firestore, register/enforce App Check for the deployed web app, then deploy the rules:
```bash
firebase deploy --only firestore:rules,firestore:indexes
```
The deployed rules enforce user-level isolation where `request.auth.uid == userId` for encrypted stores with a default-deny posture. In Privacy & Audit, choose **Sign in & sync ciphertext**. The app sends ciphertext records and passphrase-wrapped metadata only; it omits the recovery verifier. To use another device, restore the same encrypted vault backup and unlock it first. Conflicting vault keys fail closed. This implementation does not sync deletions or relationship links. Console configuration and rules deployment do not prove that live sync or App Check attestation has been exercised.

## 4. Remote Config routing threshold

Remote Config key `on_device_max_chars` controls the long-note threshold (integer/string value, clamped to 1,000–50,000 characters). MindVault uses a local default of `8000` when Firebase is absent or Remote Config fetch fails. Set a published value to tune the threshold. The threshold changes a routing explanation and deferred-review behavior; it never grants cloud consent or transmits note contents.

## 5. Firebase AI Logic inference modes

The Firebase AI Logic hybrid Web SDK exposes `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `PREFER_IN_CLOUD`, and `ONLY_IN_CLOUD`. MindVault uses `ONLY_ON_DEVICE` for the Firebase local model and `ONLY_IN_CLOUD` only after capsule approval. It avoids the preference/fallback modes so sensitive content cannot be sent as an implicit fallback and the inspector can report a strict execution source.

## 6. Web platform and runtime evidence

The Web app remains supported. Its Firebase AI Logic on-device path uses Chrome's Prompt API on desktop Chrome 139+; MindVault does not select or independently verify a specific Gemini Nano generation.

In **Runtime Readiness & Verification**, the local probe counts as Firebase AI Logic on-device evidence only if the returned SDK metadata reports `on_device`. A Chrome Prompt API or deterministic offline result is still local processing, but does not prove the Firebase AI Logic path ran. This probe does not call the cloud. To verify cloud, use a user-reviewed and approved Context Capsule, then check the app's reported SDK route and Firebase/App Check project telemetry. Configuration values and an App Check site key alone are not proof that registration, enforcement, or live attestation works.

## 7. Android app

MindVault includes a Capacitor Android shell with a native Firebase AI Logic bridge. The same React/Vite product and encrypted browser vault are packaged for Android; the bridge exposes strict local-only inference and capsule-gated cloud inference. The native bridge independently rechecks capsule approval and digest before transmission. Android calls install Play Integrity App Check when a Firebase app is configured; production requests must also pass Firebase project-side App Check enforcement.

1. In Firebase Console, add an **Android app** to the project with package name `com.mindvault.app` (see `android/app/build.gradle`). Download its `google-services.json` to `android/app/google-services.json`. This file is gitignored and must not be committed.
2. Enable Firebase AI Logic. Register the Android app under **Build > App Check**, select **Play Integrity**, configure the Play Integrity app settings, then enforce App Check for Firebase AI Logic after validating the registered app. Use the signing certificate fingerprints required by your Firebase/Play Console setup. Debug builds use Firebase's debug provider; register its printed debug token in the Firebase Console for development, and never use that provider in a release build. Release builds use Play Integrity.
3. Install Android Studio, JDK 21, and Android SDK Platform 35 or newer. Run from the repository:

   ```bash
   npm run android:sync
   npm run android:open
   ```

   Let Gradle sync, select a connected device or emulator, then Run. Alternatively, with Android SDK tools and a device configured, `npm run android:run` builds and installs the app.

The project uses Firebase AI Logic Android SDK `18.2.0` and on-device extension `16.0.0-beta08`. Firebase currently documents Android hybrid inference as experimental. MindVault requests the `PREVIEW` on-device model category; this is a device/system-selected preview path, not a guarantee of Gemini Nano 4 or support on all Android devices. Runtime readiness and each response report the SDK model/source when available. Initial model download may require network; eligible devices can run locally afterward. If unavailable, the app uses the deterministic local processor and never silently sends the request to cloud.

Cloud inference uses `ONLY_IN_CLOUD` after existing capsule approval and App Check. The native bridge rejects missing Firebase setup, unapproved/tampered capsules, or responses whose SDK source is not `IN_CLOUD`. This workspace did not include JDK/Android SDK or a configured Firebase Android app, so Gradle compilation, device inference, and live Play Integrity attestation still need validation on a configured machine. iOS is not part of this implementation.
