/** Reports environment configuration presence; it does not prove service availability or valid attestation. */
export function isFirebaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
    import.meta.env.VITE_FIREBASE_PROJECT_ID &&
    import.meta.env.VITE_FIREBASE_APP_ID
  );
}

export function isCloudConfigured(): boolean {
  return isFirebaseConfigured() && Boolean(import.meta.env.VITE_RECAPTCHA_SITE_KEY);
}
