import React, { useState, useEffect, useRef, useCallback } from 'react';
import { db } from '../db/database';
import { vault } from '../crypto/vault';
import { memoryRepo } from '../db/memoryRepo';
import { searchIndex } from '../search/indexer';
import { CapabilityResolver, type DeviceCapabilities } from '../ai/capabilityResolver';
import { Header } from './components/Header';
import { VaultUnlock } from './components/VaultUnlock';
import { SmartCapture } from './components/SmartCapture';
import { DailyMemorySpotlight } from './components/DailyMemorySpotlight';
import { StudyContinuity } from './components/StudyContinuity';
import { DeferredEnrichmentQueue } from './components/DeferredEnrichmentQueue';
import { MemoryList } from './components/MemoryList';
import { ReceiptViewer } from './components/ReceiptViewer';
import { CapsuleModal } from './components/CapsuleModal';
import { IdeaTrailView } from './components/IdeaTrailView';
import { ForgottenGems } from './components/ForgottenGems';
import { PrivacyCenter } from './components/PrivacyCenter';
import { DemoSuite } from './components/DemoSuite';
import { ModelPreflightModal } from './components/ModelPreflightModal';
import { CommandPalette } from './components/CommandPalette';
import type { VaultMetadata, Memory } from '../types';
import { refreshRoutingConfig } from '../config/routingConfig';
import { AuditLogger } from '../audit/auditLogger';
import { aggregateHybridLedger, formatByteCount } from '../audit/hybridLedger';
import { AccessibilityCenter, type AccessibilityPreferences } from './components/AccessibilityCenter';
import { HandsFreeController, type HandsFreeControllerHandle } from './components/HandsFreeController';
import type { FaceEffectCapture } from './components/HandsFreeController';
import { SignBridge } from './components/SignBridge';
import { FirewallJutsu, FirewallJutsuOverlay, InfinityDomainOverlay, KamehamehaOverlay, BajrangGunOverlay } from './components/FirewallJutsu';
import { isAndroidNative } from '../platform/nativeAI';

type Appearance = 'light' | 'dark';
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
const ACCESSIBILITY_DEFAULTS: AccessibilityPreferences = { textScale: 'standard', highContrast: false, reduceMotion: false, dwellEnabled: true, pointerMode: 'face', scrollGestureEnabled: true, scrollSensitivity: 2.5, zoomGestureEnabled: true, screenZoom: 100, faceGateEnabled: false };

function loadAccessibilityPreferences(): AccessibilityPreferences {
  try {
    const value = JSON.parse(window.localStorage.getItem('mindvault-accessibility') || 'null');
    if (!value || !['standard', 'large', 'largest'].includes(value.textScale)) return ACCESSIBILITY_DEFAULTS;
    return {
      textScale: value.textScale,
      highContrast: value.highContrast === true,
      reduceMotion: value.reduceMotion === true,
      dwellEnabled: value.dwellEnabled !== false,
      pointerMode: value.pointerMode === 'hand' ? 'hand' : 'face',
      scrollGestureEnabled: value.scrollGestureEnabled !== false,
      scrollSensitivity: typeof value.scrollSensitivity === 'number' ? Math.min(4, Math.max(1, value.scrollSensitivity)) : 2.5,
      zoomGestureEnabled: value.zoomGestureEnabled !== false,
      screenZoom: typeof value.screenZoom === 'number' ? Math.min(150, Math.max(80, value.screenZoom)) : 100,
      faceGateEnabled: value.faceGateEnabled === true,
    };
  } catch { return ACCESSIBILITY_DEFAULTS; }
}

function getSavedAppearance(): Appearance {
  try {
    return window.localStorage.getItem('mindvault-appearance') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const App: React.FC = () => {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [hasExistingVault, setHasExistingVault] = useState(false);
  const [vaultMeta, setVaultMeta] = useState<VaultMetadata | null>(null);
  const [activeTab, setActiveTab] = useState('capture');
  const [memories, setMemories] = useState<Memory[]>([]);
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [focalMemoryForTrail, setFocalMemoryForTrail] = useState<Memory | null>(null);
  const [isPreflightOpen, setIsPreflightOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(getSavedAppearance);
  const [enrichmentMemoryIds, setEnrichmentMemoryIds] = useState<string[]>([]);
  const [sessionStartedAt] = useState(() => Date.now());
  const [sessionBytesSent, setSessionBytesSent] = useState<number | null>(null);
  const [accessibilityPreferences, setAccessibilityPreferences] = useState<AccessibilityPreferences>(loadAccessibilityPreferences);
  const [headPointerActive, setHeadPointerActive] = useState(false);
  const [headPointerStatus, setHeadPointerStatus] = useState('Camera is off. Nothing is being tracked.');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => isAndroidNative() || window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [jutsuScreenLocked, setJutsuScreenLocked] = useState(false);
  const [infinityDomainActive, setInfinityDomainActive] = useState(false);
  const [domainPortrait, setDomainPortrait] = useState<FaceEffectCapture | null>(null);
  const activateInfinityDomain = useCallback((capture: FaceEffectCapture | null) => {
    headPointerRef.current?.stop();
    setHeadPointerActive(false);
    setDomainPortrait(capture);
    setInfinityDomainActive(true);
  }, []);
  const dismissInfinityDomain = useCallback(() => {
    setInfinityDomainActive(false);
    setDomainPortrait(null);
  }, []);
  const [kamehamehaActive, setKamehamehaActive] = useState(false);
  const dismissKamehameha = useCallback(() => setKamehamehaActive(false), []);
  const [bajrangGunActive, setBajrangGunActive] = useState(false);
  const dismissBajrangGun = useCallback(() => setBajrangGunActive(false), []);
  const [faceTemplate, setFaceTemplate] = useState<number[] | null>(null);
  const headPointerRef = useRef<HandsFreeControllerHandle>(null);

  useEffect(() => {
    if (!isUnlocked) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('mindvaultTab') !== 'sign-bridge') return;
    setActiveTab('sign-bridge');
    url.searchParams.delete('mindvaultTab');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [isUnlocked]);

  const handleAccessibilityChange = (next: AccessibilityPreferences) => {
    setAccessibilityPreferences(next);
    try { window.localStorage.setItem('mindvault-accessibility', JSON.stringify(next)); } catch { /* settings remain active for this session */ }
  };

  useEffect(() => {
    document.documentElement.dataset.theme = appearance;
    try {
      window.localStorage.setItem('mindvault-appearance', appearance);
    } catch {
      // Theme remains active for this session when storage is unavailable.
    }
  }, [appearance]);

  useEffect(() => {
    document.documentElement.dataset.textScale = accessibilityPreferences.textScale;
    document.documentElement.dataset.highContrast = String(accessibilityPreferences.highContrast);
    document.documentElement.dataset.reduceMotion = String(accessibilityPreferences.reduceMotion);
    document.documentElement.style.zoom = `${accessibilityPreferences.screenZoom}%`;
  }, [accessibilityPreferences]);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setShowInstallHelp(false);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) {
      setShowInstallHelp(current => !current);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setIsInstalled(true);
    setInstallPrompt(null);
  };

  // Global keyboard shortcuts (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isUnlocked) {
          setIsCommandPaletteOpen(prev => !prev);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUnlocked]);
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isUnlocked) { setSessionBytesSent(null); return; }
    let active = true;
    const refreshSessionLedger = async () => {
      const events = await AuditLogger.getAllEvents();
      if (active) setSessionBytesSent(aggregateHybridLedger(events, memories, sessionStartedAt).sessionBytesSent);
    };
    void refreshSessionLedger();
    const timer = window.setInterval(() => void refreshSessionLedger(), 2000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isUnlocked, memories, sessionStartedAt]);

  // Inspect existing vault and capabilities on mount
  useEffect(() => {
    checkExistingVault();
    inspectSystemCapabilities();
    void refreshRoutingConfig();

    // Register auto-lock listener
    const unregister = vault.registerLockListener(() => {
      setIsUnlocked(false);
      setJutsuScreenLocked(false);
      setMemories([]);
      searchIndex.clear();
    });

    return unregister;
  }, []);

  const checkExistingVault = async () => {
    try {
      const meta = await db.vaultMeta.get('vault-primary');
      if (meta) {
        setHasExistingVault(true);
        setVaultMeta(meta);
      } else {
        setHasExistingVault(false);
      }
    } catch (err) {
      console.error('Failed to inspect existing vault', err);
    }
  };

  const inspectSystemCapabilities = async () => {
    const caps = await CapabilityResolver.inspectCapabilities();
    setCapabilities(caps);
    // Attempt priming on-device model
    await CapabilityResolver.initializeDeviceModel();
  };

  const handleUnlock = async (passphrase: string): Promise<boolean> => {
    if (!vaultMeta) return false;
    const success = await vault.unlockVault(passphrase, vaultMeta);
    if (success) {
      setIsUnlocked(true);
      await loadDecryptedMemories();
    }
    return success;
  };

  const handleInitialize = async (passphrase: string, recoveryPhrase: string): Promise<void> => {
    const meta = await vault.initializeVault(passphrase, recoveryPhrase);
    await db.vaultMeta.put(meta);
    setVaultMeta(meta);
    setHasExistingVault(true);
    setIsUnlocked(true);
    await loadDecryptedMemories();
  };

  const loadDecryptedMemories = async () => {
    const list = await memoryRepo.getAllDecrypted();
    setMemories(list);
    searchIndex.rebuild(list);
  };

  const handleLock = () => {
    vault.lock();
  };

  const handleMemoryCreated = (newMem: Memory) => {
    setMemories(prev => [newMem, ...prev]);
  };

  const handleMemoryUpdated = (updatedMem: Memory) => {
    setMemories(prev => prev.map(m => (m.id === updatedMem.id ? updatedMem : m)));
  };

  const handleMemoryDeleted = (id: string) => {
    setMemories(prev => prev.filter(m => m.id !== id));
  };

  const handleSelectForTrail = (mem: Memory) => {
    setFocalMemoryForTrail(mem);
    setActiveTab('trails');
  };

  return (
    <div className="vault-canvas min-h-screen bg-midnight-950 text-slate-100 flex flex-col font-sans">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isUnlocked={isUnlocked}
        onLock={handleLock}
        capabilities={capabilities}
        isOnline={isOnline}
        onOpenPreflight={() => setIsPreflightOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        appearance={appearance}
        onToggleAppearance={() => setAppearance(current => current === 'light' ? 'dark' : 'light')}
      />

      {!isInstalled && <div className="mx-auto mt-3 flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <p className="text-xs text-slate-400">Install MindVault for a home-screen app experience. Your encrypted vault stays on this device.</p>
        <button type="button" onClick={() => void handleInstallApp()} className="rounded-lg border border-vault-electric/30 bg-vault-electric/10 px-3 py-2 text-xs font-semibold text-vault-electricLight hover:bg-vault-electric/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Install on this device</button>
        {showInstallHelp && <p role="status" className="w-full rounded-lg border border-midnight-700 bg-midnight-900 p-3 text-xs text-slate-300">In Chrome, open the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. For an Android APK, use the latest <code>mindvault-android-debug</code> artifact in this repository’s GitHub Actions workflow.</p>}
      </div>}

      <ModelPreflightModal
        isOpen={isPreflightOpen}
        onClose={() => setIsPreflightOpen(false)}
        capabilities={capabilities}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        setActiveTab={setActiveTab}
        onOpenPreflight={() => setIsPreflightOpen(true)}
        onLockVault={handleLock}
        memories={memories}
        onSelectMemory={(mem) => {
          setFocalMemoryForTrail(mem);
          setActiveTab('trails');
        }}
      />

      {isUnlocked && <HandsFreeController
        ref={headPointerRef}
        active={headPointerActive}
        dwellEnabled={accessibilityPreferences.dwellEnabled}
        mode={accessibilityPreferences.pointerMode}
        scrollEnabled={accessibilityPreferences.scrollGestureEnabled}
        scrollSensitivity={accessibilityPreferences.scrollSensitivity}
        zoomEnabled={accessibilityPreferences.zoomGestureEnabled}
        zoomScale={accessibilityPreferences.screenZoom}
        onZoomChange={screenZoom => handleAccessibilityChange({ ...accessibilityPreferences, screenZoom })}
        onStatus={setHeadPointerStatus}
        onActiveChange={setHeadPointerActive}
        onFirewallJutsuTrigger={() => {
          headPointerRef.current?.stop();
          setHeadPointerActive(false);
          setJutsuScreenLocked(true);
        }}
        onDomainExpansionTrigger={activateInfinityDomain}
        onKamehamehaTrigger={() => {
          headPointerRef.current?.stop();
          setHeadPointerActive(false);
          setKamehamehaActive(true);
        }}
        onBajrangGunTrigger={() => {
          headPointerRef.current?.stop();
          setHeadPointerActive(false);
          setBajrangGunActive(true);
        }}
        faceGateEnabled={accessibilityPreferences.faceGateEnabled}
        faceTemplate={faceTemplate}
      />}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isUnlocked && <div className="mb-4 flex justify-end"><div role="status" aria-live="polite" aria-label="Data transferred off this device this session" className="rounded-full border border-vault-electric/20 bg-midnight-900 px-3 py-1.5 text-[10px] font-mono text-slate-300">{sessionBytesSent === null ? 'Checking transfer ledger…' : `${formatByteCount(sessionBytesSent)} sent off this device this session`}</div></div>}
        {!isUnlocked ? (
          <VaultUnlock
            hasExistingVault={hasExistingVault}
            metadata={vaultMeta}
            onUnlock={handleUnlock}
            onInitialize={handleInitialize}
          />
        ) : (
          <div>
            {activeTab === 'capture' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-vault-electric/15 bg-vault-electric/5 px-4 py-3 text-xs text-slate-300">
                  <span className="font-semibold text-vault-electricLight">StudyFlow · exam-prep students</span> — pick up where you left off and test recall from your own notes, locally.
                </div>
                <StudyContinuity memories={memories} onOpen={handleSelectForTrail} onCompareCloud={ids => { setEnrichmentMemoryIds(ids); setActiveTab('capsule'); }} />
                <DeferredEnrichmentQueue memories={memories} isOnline={isOnline} onReview={memory => { setEnrichmentMemoryIds([memory.id]); setActiveTab('capsule'); }} />
                <DailyMemorySpotlight memories={memories} onExplore={handleSelectForTrail} />
                <SmartCapture onMemoryCreated={handleMemoryCreated} />
                <MemoryList
                  memories={memories}
                  onMemoryUpdated={handleMemoryUpdated}
                  onMemoryDeleted={handleMemoryDeleted}
                  onSelectForTrail={handleSelectForTrail}
                />
              </div>
            )}

            {activeTab === 'receipts' && (
              <ReceiptViewer
                memories={memories}
                onOpenMemory={handleSelectForTrail}
              />
            )}

            {activeTab === 'capsule' && (
              <CapsuleModal
                memories={memories}
                initialMemoryIds={enrichmentMemoryIds}
                onSynthesisComplete={loadDecryptedMemories}
              />
            )}

            {activeTab === 'trails' && (
              <IdeaTrailView
                memories={memories}
                initialFocusMemory={focalMemoryForTrail}
              />
            )}

            {activeTab === 'gems' && (
              <ForgottenGems
                memories={memories}
                onOpenMemory={handleSelectForTrail}
              />
            )}

            {activeTab === 'privacy' && (
              <PrivacyCenter
                metadata={vaultMeta}
                capabilities={capabilities}
                memories={memories}
                onOpenPreflight={() => setIsPreflightOpen(true)}
                onVaultRestored={(restoredMetadata) => {
                  setVaultMeta(restoredMetadata);
                  setHasExistingVault(true);
                }}
              />
            )}

            {activeTab === 'accessibility' && <AccessibilityCenter
              preferences={accessibilityPreferences}
              onPreferencesChange={handleAccessibilityChange}
              headPointerActive={headPointerActive}
              headPointerStatus={headPointerStatus}
              headPointerMode={accessibilityPreferences.pointerMode}
              onPointerModeChange={mode => handleAccessibilityChange({ ...accessibilityPreferences, pointerMode: mode })}
              onStartPointer={() => void headPointerRef.current?.start()}
              onStopPointer={() => headPointerRef.current?.stop()}
              onCalibratePointer={() => headPointerRef.current?.calibrate()}
              onJutsuTriggered={() => setJutsuScreenLocked(true)}
              faceTemplate={faceTemplate}
              onFaceTemplateChange={setFaceTemplate}
            />}

            {activeTab === 'sign-bridge' && <SignBridge />}

            {activeTab === 'demo' && (
              <DemoSuite
                onDatasetReloaded={loadDecryptedMemories}
                setActiveTab={setActiveTab}
                memories={memories}
              />
            )}
          </div>
        )}
      </main>

      {isUnlocked && jutsuScreenLocked && <FirewallJutsuOverlay onUnlock={() => setJutsuScreenLocked(false)} />}
      {isUnlocked && infinityDomainActive && <InfinityDomainOverlay onDismiss={dismissInfinityDomain} portrait={domainPortrait} />}
      {isUnlocked && kamehamehaActive && <KamehamehaOverlay onDismiss={dismissKamehameha} />}
      {isUnlocked && bajrangGunActive && <BajrangGunOverlay onDismiss={dismissBajrangGun} />}

      {/* Subtle Footer */}
      <footer className="border-t border-midnight-900 py-4 text-center text-[11px] font-mono text-slate-600">
        MINDVAULT V4.0 · The Personal Knowledge Continuity System · Zero-Knowledge Local Memory
      </footer>
    </div>
  );
};
