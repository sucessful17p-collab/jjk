import { registerPlugin } from '@capacitor/core';
import { isAndroidNative } from './nativeAI';

export interface HandsFreeOverlayPluginType {
  isAccessibilityEnabled(): Promise<{ enabled: boolean }>;
  openAccessibilitySettings(): Promise<void>;
  hasOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
  updateCursor(options: { x: number; y: number }): Promise<void>;
  showCursor(options: { visible: boolean }): Promise<void>;
  dispatchClick(options: { x: number; y: number }): Promise<{ dispatched: boolean }>;
}

export const HandsFreeOverlay = registerPlugin<HandsFreeOverlayPluginType>('HandsFreeOverlay');

export async function checkSystemWideCapabilities(): Promise<{
  isNative: boolean;
  accessibilityEnabled: boolean;
  overlayGranted: boolean;
}> {
  if (!isAndroidNative()) {
    return { isNative: false, accessibilityEnabled: false, overlayGranted: false };
  }
  try {
    const [acc, ov] = await Promise.all([
      HandsFreeOverlay.isAccessibilityEnabled(),
      HandsFreeOverlay.hasOverlayPermission(),
    ]);
    return {
      isNative: true,
      accessibilityEnabled: acc.enabled,
      overlayGranted: ov.granted,
    };
  } catch (err) {
    console.warn('Could not check system-wide hands-free capabilities', err);
    return { isNative: true, accessibilityEnabled: false, overlayGranted: false };
  }
}
