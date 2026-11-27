import React, { useState, useEffect } from 'react';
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

type Appearance = 'light' | 'dark';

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

  useEffect(() => {
    document.documentElement.dataset.theme = appearance;
    try {
      window.localStorage.setItem('mindvault-appearance', appearance);
    } catch {
      // Theme remains active for this session when storage is unavailable.
    }
  }, [appearance]);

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

  // Inspect existing vault and capabilities on mount
  useEffect(() => {
    checkExistingVault();
    inspectSystemCapabilities();
    void refreshRoutingConfig();

    // Register auto-lock listener
    const unregister = vault.registerLockListener(() => {
      setIsUnlocked(false);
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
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

      {/* Subtle Footer */}
      <footer className="border-t border-midnight-900 py-4 text-center text-[11px] font-mono text-slate-600">
        MINDVAULT V4.0 · The Personal Knowledge Continuity System · Zero-Knowledge Local Memory
      </footer>
    </div>
  );
};
