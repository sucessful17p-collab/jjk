import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider, type AppCheck } from 'firebase/app-check';

// Centralized Firebase configuration
export const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-mindvault-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'mindvault-v4.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'mindvault-v4',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'mindvault-v4.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1234567890',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1234567890:web:abcdef123456',
};

// Documented production cloud reasoning model
export const CLOUD_MODEL_ID = 'gemini-2.5-flash';

let app: FirebaseApp | null = null;
let appCheck: AppCheck | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!app) {
    if (getApps().length > 0) {
      app = getApps()[0];
    } else {
      app = initializeApp(FIREBASE_CONFIG);
    }
  }
  return app;
}

export function initAppCheck(): AppCheck | null {
  if (appCheck) return appCheck;
  const currentApp = getFirebaseApp();

  try {
    const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
    if (recaptchaSiteKey && typeof window !== 'undefined') {
      appCheck = initializeAppCheck(currentApp, {
        provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      // In development / demo environments without production ReCaptcha keys,
      // use custom attestation provider so app check integration flows safely.
      appCheck = initializeAppCheck(currentApp, {
        provider: new CustomProvider({
          getToken: async () => ({
            token: 'mindvault_attested_demo_token_' + Date.now(),
            expireTimeMillis: Date.now() + 3600 * 1000,
          })
        }),
        isTokenAutoRefreshEnabled: true,
      });
    }
  } catch (err) {
    console.warn('App Check initialization note:', err);
  }

  return appCheck;
}
