import { registerPlugin } from '@capacitor/core';
import { isAndroidNative } from './nativeAI';

export interface HandsFreeOverlayPluginType {
  isAccessibilityEnabled(): Promise<{ enabled: boolean }>;
  openAccessibilitySettings(): Promise<void>;
  updateCursor(options: { x: number; y: number }): Promise<void>;
  showCursor(options: { visible: boolean }): Promise<void>;
  dispatchClick(options: { x: number; y: number }): Promise<{ dispatched: boolean }>;
  dispatchScroll(options: { x: number; y: number; deltaY: number }): Promise<{ dispatched: boolean }>;
}

export const HandsFreeOverlay = registerPlugin<HandsFreeOverlayPluginType>('HandsFreeOverlay');

export async function checkSystemWideCapabilities(): Promise<{
  isNative: boolean;
  accessibilityEnabled: boolean;
}> {
  if (!isAndroidNative()) {
    return { isNative: false, accessibilityEnabled: false };
  }
  try {
    const acc = await HandsFreeOverlay.isAccessibilityEnabled();
    return {
      isNative: true,
      accessibilityEnabled: acc.enabled,
    };
  } catch (err) {
    console.warn('Could not check system-wide hands-free capabilities', err);
    return { isNative: true, accessibilityEnabled: false };
  }
}
