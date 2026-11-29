import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import type { AppCheck } from 'firebase/app-check';
import { isFirebaseConfigured } from './firebaseStatus';
export { isCloudConfigured, isFirebaseConfigured } from './firebaseStatus';

// Centralized Firebase configuration
export const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

// Documented production cloud reasoning model
export const CLOUD_MODEL_ID = 'gemini-3.5-flash-lite';

function assertFirebaseConfigured(): void {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase AI Logic is not configured. Add the Firebase web app settings to your .env.local file.');
  }
}

let app: FirebaseApp | null = null;
let appCheck: AppCheck | null = null;

export function getFirebaseApp(): FirebaseApp {
  assertFirebaseConfigured();
  if (!app) {
    if (getApps().length > 0) {
      app = getApps()[0];
    } else {
      app = initializeApp(FIREBASE_CONFIG);
    }
  }
  return app;
}

export async function initAppCheck(): Promise<AppCheck> {
  if (appCheck) return appCheck;
  const currentApp = getFirebaseApp();

  const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  if (!recaptchaSiteKey) {
    throw new Error('Firebase App Check is not configured. Set VITE_RECAPTCHA_SITE_KEY before using cloud reasoning.');
  }

  if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG === 'true' && typeof self !== 'undefined') {
    (self as typeof self & { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check');
  appCheck = initializeAppCheck(currentApp, {
    provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });

  return appCheck;
}
