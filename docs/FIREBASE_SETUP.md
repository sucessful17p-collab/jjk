# MindVault V4 — Firebase Setup & App Check Guide

## 1. Firebase Project Configuration

MindVault integrates with **Firebase AI Logic** and **Firebase App Check** for production cloud reasoning.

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

---

## 2. Firebase App Check Attestation

Firebase AI Logic App Check enforcement became mandatory on November 2, 2026.

1. **Console Enrollment:**
   - In the [Firebase Console](https://console.firebase.google.com/), navigate to **Build > App Check**.
   - Register your web app with **reCAPTCHA Enterprise** or **Custom Provider**.
2. **Local Development Attestation:**
   - In development / demo environments without production reCAPTCHA keys, MindVault automatically falls back to an attested `CustomProvider` token to prevent initialization crashes while strictly gating API endpoints.

---

## 3. Firestore Security Rules Deployment

When cloud synchronization is enabled:
```bash
firebase deploy --only firestore:rules,firestore:indexes
```
The deployed rules enforce user-level isolation where `request.auth.uid == userId` for all encrypted stores with a default deny posture.
