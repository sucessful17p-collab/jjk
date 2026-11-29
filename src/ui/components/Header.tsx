import React from 'react';
import {
  Shield,
  Lock,
  Cpu,
  Wifi,
  WifiOff,
  Sparkles,
  BookOpen,
  Search,
  Network,
  History,
  FileCheck2,
  Sliders,
  Sun,
  Moon,
  Accessibility,
  MessageSquareText,
  Flame,
} from 'lucide-react';
import type { DeviceCapabilities } from '../../ai/capabilityResolver';

type Appearance = 'light' | 'dark';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isUnlocked: boolean;
  onLock: () => void;
  capabilities: DeviceCapabilities | null;
  isOnline: boolean;
  onOpenPreflight: () => void;
  onOpenCommandPalette: () => void;
  appearance: Appearance;
  onToggleAppearance: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  isUnlocked,
  onLock,
  capabilities,
  isOnline,
  onOpenPreflight,
  onOpenCommandPalette,
  appearance,
  onToggleAppearance,
}) => {
  const tabs = [
    { id: 'capture', label: 'Capture & Memories', icon: BookOpen },
    { id: 'receipts', label: 'Receipts & Recall', icon: FileCheck2 },
    { id: 'capsule', label: 'Context Capsule', icon: Sparkles },
    { id: 'trails', label: 'Idea Trails', icon: Network },
    { id: 'gems', label: 'Forgotten Gems', icon: History },
    { id: 'privacy', label: 'Privacy & Audit', icon: Shield },
    { id: 'accessibility', label: 'Access & Hands-free', icon: Accessibility },
    { id: 'sign-bridge', label: 'Sign Bridge', icon: MessageSquareText },
    { id: 'firewall-jutsu', label: 'Firewall Jutsu', icon: Flame },
    { id: 'demo', label: 'Demo Suite', icon: Sliders },
  ];

  return (
    <header className="border-b border-midnight-800 bg-midnight-900/90 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Identity */}
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-vault-violet to-vault-electric flex items-center justify-center shadow-lg shadow-vault-violet/20">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-lg tracking-tight text-vault-violetLight">
                  MINDVAULT
                </span>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-vault-violet/10 border border-vault-violet/30 text-vault-violetLight">
                  V4.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono -mt-0.5">
                Your Mind, Remembered.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleAppearance}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-midnight-700 bg-midnight-850 px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-midnight-800 hover:text-vault-violetLight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-violet"
            aria-label={`Switch to ${appearance === 'light' ? 'dark' : 'light'} appearance`}
            title={`Switch to ${appearance === 'light' ? 'dark' : 'light'} appearance`}
          >
            {appearance === 'light' ? <Moon className="h-3.5 w-3.5" aria-hidden="true" /> : <Sun className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{appearance === 'light' ? 'Dark' : 'Light'}</span>
          </button>

          {/* System & Hardware Readiness Badges */}
          <div className="hidden md:flex items-center space-x-3">
            {/* Command Palette Quick Trigger */}
            {isUnlocked && (
              <button
                onClick={onOpenCommandPalette}
                className="flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-mono bg-midnight-850 hover:bg-midnight-800 border border-midnight-700 text-slate-400 hover:text-slate-200 transition-colors"
                title="Open Command Palette (Ctrl+K or Cmd+K)"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search / Commands</span>
                <kbd className="text-[10px] bg-midnight-950 px-1.5 py-0.5 rounded border border-midnight-700 text-slate-500">
                  Ctrl+K
                </kbd>
              </button>
            )}

            {/* Online / Offline Status */}
            <div
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-mono border ${
                isOnline
                  ? 'bg-midnight-850 border-emerald-500/30 text-emerald-400'
                  : 'bg-midnight-850 border-amber-500/30 text-amber-400'
              }`}
              title={isOnline ? 'Online mode available' : 'Operating fully offline'}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Network Connected' : 'Offline Mode'}</span>
            </div>

            {/* Chrome Prompt API capability; Firebase inference provenance is checked per request. */}
            <button
              onClick={onOpenPreflight}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-mono border hover:ring-1 hover:ring-vault-electric transition-all ${
                capabilities?.promptApiAvailable
                  ? 'bg-midnight-850 border-vault-electric/40 text-vault-electricLight'
                  : 'bg-midnight-850 border-midnight-700 text-slate-400 hover:text-slate-200'
              }`}
              title="Check browser model availability and Firebase AI Logic execution provenance"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {capabilities?.promptApiAvailable
                  ? `Prompt API: ${capabilities.modelAvailability}`
                  : 'Local inference available'}
              </span>
              <span className="text-[10px] text-vault-electricLight underline ml-1">Preflight</span>
            </button>

            {/* Lock Button */}
            {isUnlocked && (
              <button
                onClick={onLock}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 hover:text-white border border-midnight-700 hover:border-slate-500 transition-all shadow-sm"
                title="Lock vault immediately and clear decrypted memory cache"
              >
                <Lock className="w-3.5 h-3.5 text-vault-rose" />
                <span>Lock Vault</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        {isUnlocked && (
          <nav className="flex space-x-1 overflow-x-auto py-2 -mx-2 px-2 scrollbar-none">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-vault-violet/15 text-vault-violetLight border border-vault-violet/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-midnight-850'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-vault-violetLight' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};
