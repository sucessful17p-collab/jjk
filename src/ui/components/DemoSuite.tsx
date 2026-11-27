import React, { useState } from 'react';
import {
  Sliders,
  Play,
  RotateCcw,
  CheckCircle2,
  FileCheck2,
  Sparkles,
  Network,
  History,
  ShieldCheck,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { DemoRunner } from '../../demo/demoRunner';
import type { Memory } from '../../types';

interface DemoSuiteProps {
  onDatasetReloaded: () => Promise<void>;
  setActiveTab: (tab: string) => void;
  memories: Memory[];
}

export const DemoSuite: React.FC<DemoSuiteProps> = ({
  onDatasetReloaded,
  setActiveTab,
  memories,
}) => {
  const [seedingStatus, setSeedingStatus] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  const handleSeed = async () => {
    setIsSeeding(true);
    setSeedingStatus('Starting deterministic seeding of StudyFlow dataset...');
    try {
      await DemoRunner.resetAndSeedStudyflow(status => {
        setSeedingStatus(status);
      });
      await onDatasetReloaded();
      setTimeout(() => setSeedingStatus(null), 4000);
    } catch (err: any) {
      setSeedingStatus(`Error: ${err.message}`);
    } finally {
      setIsSeeding(false);
    }
  };

  const scenarios = [
    {
      title: 'Scenario 1: Offline Thought Capture & Envelope Encryption',
      desc: 'Capture an idea offline. It is encrypted in AES-256-GCM with a unique 96-bit IV before saving to IndexedDB.',
      action: () => setActiveTab('capture'),
      tabName: 'Capture & Memories',
      icon: Lock,
    },
    {
      title: 'Scenario 2: Verifiable Memory Receipts (Provenance vs Truth)',
      desc: 'Ask "What is the key management design for envelope encryption?" Observe exact byte offsets and SHA-256 quote hash.',
      action: () => setActiveTab('receipts'),
      tabName: 'Receipts & Recall',
      icon: FileCheck2,
    },
    {
      title: 'Scenario 3: Contradiction Detection & Side-by-Side Visibility',
      desc: 'Search cloud sync proposal. Observe that the CONTRADICTS edge warns you of conflicting earlier decisions without silent overwrites.',
      action: () => setActiveTab('receipts'),
      tabName: 'Receipts & Recall',
      icon: AlertTriangle,
    },
    {
      title: 'Scenario 4: Private Context Capsule & Transmission Hash Lock',
      desc: 'Construct a Context Preview for complex cloud reasoning. Prune excerpts and inspect the locked SHA-256 digest.',
      action: () => setActiveTab('capsule'),
      tabName: 'Context Capsule',
      icon: Sparkles,
    },
    {
      title: 'Scenario 5: Source-Linked Idea Trails (Knowledge Evolution)',
      desc: 'Trace the chronological development of Zero-Knowledge requirements from origin to modern key architecture.',
      action: () => setActiveTab('trails'),
      tabName: 'Idea Trails',
      icon: Network,
    },
    {
      title: 'Scenario 6: Explainable Contextual Rediscovery (Forgotten Gems)',
      desc: 'Select an active thought and query older relevant ideas. Rank using transparent signals (shared tags, conceptual overlap).',
      action: () => setActiveTab('gems'),
      tabName: 'Forgotten Gems',
      icon: History,
    },
    {
      title: 'Scenario 7: Processing Source Transparency & Audit Center',
      desc: 'Inspect real execution metadata distinguishing SDK_REPORTED_ON_DEVICE from SDK_REPORTED_IN_CLOUD.',
      action: () => setActiveTab('privacy'),
      tabName: 'Privacy & Audit',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Primer Box */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-vault-violetLight" />
            <h3 className="text-sm font-semibold text-white">StudyFlow Deterministic Demonstration Dataset</h3>
          </div>
          <button
            onClick={handleSeed}
            disabled={isSeeding}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-vault-violet to-vault-electric hover:opacity-90 active:scale-95 disabled:opacity-40 transition-all shadow-md shadow-vault-violet/20 flex items-center space-x-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isSeeding ? 'Seeding...' : 'Reset & Seed StudyFlow (10 Memories)'}</span>
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-3">
          Seeds ten curated, fictional, clearly-labelled memories modeling a complete product lifecycle: core idea, privacy requirements, technical discoveries, architectural contradictions, and milestones.
        </p>

        {seedingStatus && (
          <div className="p-3 rounded-xl bg-vault-violet/10 border border-vault-violet/30 text-vault-violetLight text-xs font-mono flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{seedingStatus}</span>
          </div>
        )}
      </div>

      {/* Guided Walkthrough Scenarios */}
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">
          Guided Demonstration Scenarios
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {scenarios.map((sc, idx) => {
            const Icon = sc.icon;
            return (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-midnight-900 border border-midnight-800 hover:border-vault-violet/40 transition-all flex flex-col justify-between shadow-md space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <div className="p-1.5 rounded-lg bg-midnight-950 border border-midnight-800 text-vault-violetLight">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h5 className="text-xs font-semibold text-white">{sc.title}</h5>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed font-sans">{sc.desc}</p>
                </div>

                <div className="pt-2 border-t border-midnight-800/80 flex justify-end">
                  <button
                    onClick={sc.action}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-vault-violetLight hover:text-white bg-midnight-950 hover:bg-midnight-800 border border-midnight-800 transition-colors flex items-center space-x-1"
                  >
                    <span>Jump to {sc.tabName}</span>
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
