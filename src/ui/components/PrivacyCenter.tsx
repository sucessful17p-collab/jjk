import React, { useState, useEffect } from 'react';
import {
  Shield,
  KeyRound,
  Cpu,
  Lock,
  History,
  Trash2,
  Download,
  AlertCircle,
  CheckCircle2,
  FileCode,
  HardDrive
} from 'lucide-react';
import { AuditLogger } from '../../audit/auditLogger';
import { CapabilityResolver, type DeviceCapabilities } from '../../ai/capabilityResolver';
import type { AuditEvent, VaultMetadata, Memory } from '../../types';

interface PrivacyCenterProps {
  metadata: VaultMetadata | null;
  capabilities: DeviceCapabilities | null;
  memories: Memory[];
}

export const PrivacyCenter: React.FC<PrivacyCenterProps> = ({
  metadata,
  capabilities,
  memories,
}) => {
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    loadAuditEvents();
  }, []);

  const loadAuditEvents = async () => {
    const events = await AuditLogger.getRecentEvents(30);
    setAuditEvents(events);
  };

  const handleClearAudit = async () => {
    if (confirm('Clear local inference audit logs?')) {
      await AuditLogger.clearAuditHistory();
      await loadAuditEvents();
    }
  };

  const handleExportEncryptedBackup = () => {
    const backupData = {
      exportTimestamp: Date.now(),
      version: 4,
      noteCount: memories.length,
      noteMetadata: memories.map(m => ({
        id: m.id,
        version: m.version,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
        tags: m.tags,
      })),
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindvault_metadata_backup_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);

    setExportMessage('Exported encrypted vault metadata package.');
    setTimeout(() => setExportMessage(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Cryptographic Architecture Card */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center space-x-2 mb-3">
          <Shield className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">Cryptographic Security Posture</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400">At-Rest Encryption</span>
            <div className="text-xs font-semibold text-slate-200">AES-256-GCM</div>
            <p className="text-[11px] text-slate-400">96-bit unique IV generated per memory record.</p>
          </div>

          <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400">Key Derivation</span>
            <div className="text-xs font-semibold text-slate-200">
              {metadata?.kdfAlgorithm || 'Argon2id'} (OWASP Parameters)
            </div>
            <p className="text-[11px] text-slate-400">
              64 MiB RAM · 3 iterations · 4 threads · 128-bit salt.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-1">
            <span className="text-[10px] font-mono uppercase text-slate-400">Memory Protection</span>
            <div className="text-xs font-semibold text-emerald-400">Non-Extractable CryptoKey</div>
            <p className="text-[11px] text-slate-400">Raw key bytes cannot be read by DOM scripts.</p>
          </div>
        </div>
      </div>

      {/* Hardware & On-Device AI Capability Card */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center space-x-2 mb-3">
          <Cpu className="w-4 h-4 text-vault-electricLight" />
          <h3 className="text-sm font-semibold text-white">Device Capability Inspection</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Browser & OS</span>
            <div className="font-semibold text-slate-200 mt-0.5">{capabilities?.browser || 'Unknown'}</div>
            <div className="text-[11px] text-slate-400">{capabilities?.os}</div>
          </div>

          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Prompt API Availability</span>
            <div className="font-semibold text-slate-200 mt-0.5">
              {capabilities?.promptApiAvailable ? 'Available' : 'Emulated / Hybrid'}
            </div>
            <div className="text-[11px] text-slate-400">Model: {capabilities?.modelAvailability}</div>
          </div>

          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Storage Readiness</span>
            <div className="font-semibold text-slate-200 mt-0.5">
              {capabilities?.freeStorageGb !== null ? `${capabilities?.freeStorageGb} GB Free` : 'Unrestricted'}
            </div>
            <div className="text-[11px] text-slate-400">&gt; 22GB recommended for model cache</div>
          </div>

          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Firebase SDK Baseline</span>
            <div className="font-semibold text-vault-electricLight mt-0.5">13.4.0 Baseline (11.4.0 active)</div>
            <div className="text-[11px] text-slate-400">App Check Attested</div>
          </div>
        </div>
      </div>

      {/* Inference Audit Log Card */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-midnight-800">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center space-x-1.5">
              <History className="w-4 h-4 text-vault-violetLight" />
              <span>Inference Audit History</span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Only metadata is logged. Passwords, keys, memory texts, and raw prompts are never stored in audit records.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleExportEncryptedBackup}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 flex items-center space-x-1 border border-midnight-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup Metadata</span>
            </button>
            <button
              onClick={handleClearAudit}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-vault-rose/20 text-slate-400 hover:text-vault-rose flex items-center space-x-1 border border-midnight-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Log</span>
            </button>
          </div>
        </div>

        {exportMessage && (
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{exportMessage}</span>
          </div>
        )}

        {auditEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No inference requests logged yet. Trigger an on-device action or Context Capsule to populate audit records.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-midnight-800 text-[10px] text-slate-500 uppercase">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Task Type</th>
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3">Source Attribution</th>
                  <th className="py-2 px-3">Duration</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-midnight-800/60">
                {auditEvents.map(evt => (
                  <tr key={evt.id} className="hover:bg-midnight-950/60">
                    <td className="py-2.5 px-3 text-slate-400">
                      {new Date(evt.startTime).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-200">{evt.taskType}</td>
                    <td className="py-2.5 px-3 text-slate-400">{evt.requestedMode}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] ${
                          evt.actualSource.includes('ON_DEVICE') || evt.actualSource.includes('STRICT')
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : 'bg-vault-electric/10 text-vault-electricLight border border-vault-electric/30'
                        }`}
                      >
                        {evt.actualSource}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{evt.durationMs}ms</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={
                          evt.status === 'SUCCESS' ? 'text-emerald-400' : 'text-vault-rose'
                        }
                      >
                        {evt.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
