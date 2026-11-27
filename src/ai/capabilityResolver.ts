export interface DeviceCapabilities {
  browser: string;
  isChromeDesktop: boolean;
  chromeVersion: number | null;
  os: string;
  promptApiAvailable: boolean;
  modelAvailability: 'readily' | 'after-download' | 'no' | 'unsupported';
  isModelInitialized: boolean;
  modelIdentifier: string;
  freeStorageGb: number | null;
  hardwareReadiness: 'READY' | 'DOWNLOAD_REQUIRED' | 'UNSUPPORTED';
  sdkVersion: string;
  details: string;
}

export class CapabilityResolver {
  private static cachedCapabilities: DeviceCapabilities | null = null;
  private static isInitialized = false;

  public static async inspectCapabilities(): Promise<DeviceCapabilities> {
    if (this.cachedCapabilities && this.isInitialized) {
      return this.cachedCapabilities;
    }

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isWindows = /Windows/i.test(ua);
    const isMac = /Macintosh/i.test(ua);
    const isLinux = /Linux/i.test(ua);
    const isChrome = /Chrome\//i.test(ua) && !/Edg\//i.test(ua) && !/OPR\//i.test(ua);

    let chromeVersion: number | null = null;
    const match = ua.match(/Chrome\/(\d+)/);
    if (match) {
      chromeVersion = parseInt(match[1], 10);
    }

    const os = isWindows ? 'Windows' : isMac ? 'macOS' : isLinux ? 'Linux' : 'Other';

    // Inspect the current Chrome Prompt API, with the legacy window.ai shape
    // retained for older Chromium builds.
    let promptApiAvailable = false;
    let modelAvailability: DeviceCapabilities['modelAvailability'] = 'unsupported';
    let modelIdentifier = 'Gemini Nano (Prompt API)';

    const languageModel = (globalThis as any).LanguageModel;
    const legacyLanguageModel = typeof window !== 'undefined'
      ? ((window as any).ai || (window as any).chrome?.ai)?.languageModel
      : undefined;
    if (languageModel?.availability) {
      promptApiAvailable = true;
      try {
        const availability = await languageModel.availability({
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        });
        modelAvailability = availability === 'available'
          ? 'readily'
          : availability === 'downloadable' || availability === 'downloading'
            ? 'after-download'
            : availability === 'unavailable' ? 'no' : 'unsupported';
      } catch (e) {
        modelAvailability = 'no';
      }
    } else if (legacyLanguageModel) {
      promptApiAvailable = true;
      try {
        const capabilities = await legacyLanguageModel.capabilities();
        modelAvailability = capabilities.available || 'no';
      } catch (e) {
        modelAvailability = 'no';
      }
    }

    // Inspect available storage
    let freeStorageGb: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        if (estimate.quota && estimate.usage) {
          freeStorageGb = Math.round((estimate.quota - estimate.usage) / (1024 * 1024 * 1024));
        }
      } catch (e) {
        // Storage API estimation not permitted
      }
    }

    const isChromeDesktop = isChrome && (isWindows || isMac || isLinux) && (chromeVersion ? chromeVersion >= 139 : false);

    let hardwareReadiness: DeviceCapabilities['hardwareReadiness'] = 'UNSUPPORTED';
    if (promptApiAvailable && modelAvailability === 'readily') {
      hardwareReadiness = 'READY';
    } else if (promptApiAvailable && modelAvailability === 'after-download') {
      hardwareReadiness = 'DOWNLOAD_REQUIRED';
    } else {
      hardwareReadiness = 'UNSUPPORTED';
    }

    const capabilities: DeviceCapabilities = {
      browser: isChrome ? `Chrome ${chromeVersion || ''}` : 'Non-Chrome Browser',
      isChromeDesktop,
      chromeVersion,
      os,
      promptApiAvailable,
      modelAvailability,
      isModelInitialized: this.isInitialized,
      modelIdentifier,
      freeStorageGb,
      hardwareReadiness,
      sdkVersion: '12.5.0',
      details: promptApiAvailable
        ? `Prompt API detected (${modelAvailability}). Desktop Chrome ${chromeVersion || ''} on ${os}.`
        : `Native Prompt API not detected in this session. Running with hybrid orchestration.`
    };

    this.cachedCapabilities = capabilities;
    return capabilities;
  }

  /**
   * Initializes the on-device model as required by Firebase / Chrome Prompt API spec.
   */
  public static async initializeDeviceModel(): Promise<boolean> {
    try {
      // @ts-ignore
      const languageModel = (globalThis as any).LanguageModel;
      const legacyLanguageModel = typeof window !== 'undefined'
        ? ((window as any).ai || (window as any).chrome?.ai)?.languageModel
        : undefined;
      if (languageModel?.availability) {
        // Explicitly create an initial session to prime the on-device model
        const availability = await languageModel.availability({
          expectedInputs: [{ type: 'text', languages: ['en'] }],
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        });
        // Capability inspection must not trigger a multi-gigabyte background download.
        if (availability !== 'available') {
          this.isInitialized = false;
          return false;
        }
        const session = await languageModel.create();
        if (session) {
          this.isInitialized = true;
          session.destroy?.();
          return true;
        }
      } else if (legacyLanguageModel) {
        const capabilities = await legacyLanguageModel.capabilities();
        if (capabilities.available !== 'readily') {
          this.isInitialized = false;
          return false;
        }
        const session = await legacyLanguageModel.create();
        if (session) {
          this.isInitialized = true;
          session.destroy?.();
          return true;
        }
      }
      this.isInitialized = false;
      return false;
    } catch (err) {
      console.warn('Device model initialization returned:', err);
      this.isInitialized = false;
      return false;
    }
  }
}
