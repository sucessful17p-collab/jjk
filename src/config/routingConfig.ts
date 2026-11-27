import { isFirebaseConfigured } from './firebaseStatus';

const LOCAL_DEFAULTS = { on_device_max_chars: 8000 };
let threshold = LOCAL_DEFAULTS.on_device_max_chars;
let loadedFromFirebase = false;

/** Remote Config only adjusts routing thresholds; its safe local default works
 * offline and is used unless a real Firebase fetch succeeds. */
export async function refreshRoutingConfig(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  try {
    const [{ getRemoteConfig, fetchAndActivate, getValue }, { getFirebaseApp }] = await Promise.all([
      import('firebase/remote-config'), import('./firebase'),
    ]);
    const remote = getRemoteConfig(getFirebaseApp());
    remote.defaultConfig = LOCAL_DEFAULTS;
    remote.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 0 : 60 * 60 * 1000;
    await fetchAndActivate(remote);
    const configured = Number(getValue(remote, 'on_device_max_chars').asString());
    if (Number.isFinite(configured)) threshold = Math.max(1000, Math.min(50000, configured));
    loadedFromFirebase = true;
  } catch (error) {
    console.info('Remote routing config unavailable; local defaults remain active.', error);
  }
}

export function getRoutingThreshold(): { maxOnDeviceChars: number; source: 'REMOTE_CONFIG' | 'LOCAL_DEFAULT' } {
  return { maxOnDeviceChars: threshold, source: loadedFromFirebase ? 'REMOTE_CONFIG' : 'LOCAL_DEFAULT' };
}
