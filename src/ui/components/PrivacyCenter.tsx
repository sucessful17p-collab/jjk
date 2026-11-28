import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  KeyRound,
  Cpu,
  Lock,
  History,
  Trash2,
  Download,
  Upload,
  AlertCircle,
  CheckCircle2,
  FileCode,
  HardDrive
} from 'lucide-react';
import { Cloud } from 'lucide-react';
import { AuditLogger } from '../../audit/auditLogger';
import { CapabilityResolver, type DeviceCapabilities } from '../../ai/capabilityResolver';
import { vault, type FullEncryptedBackup } from '../../crypto/vault';
import { isCloudConfigured, isFirebaseConfigured } from '../../config/firebaseStatus';
import type { AuditEvent, VaultMetadata, Memory } from '../../types';
import { syncEncryptedVault } from '../../firebase/encryptedVaultSync';
import { aggregateHybridLedger, formatByteCount } from '../../audit/hybridLedger';

interface PrivacyCenterProps {
  metadata: VaultMetadata | null;
  capabilities: DeviceCapabilities | null;
  memories: Memory[];
  onOpenPreflight?: () => void;
  onVaultRestored?: (metadata: VaultMetadata) => void;
}

export const PrivacyCenter: React.FC<PrivacyCenterProps> = ({
  metadata,
  capabilities,
  memories,
  onOpenPreflight,
  onVaultRestored,
}) => {
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const ledger = aggregateHybridLedger(auditEvents, memories);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loadAuditEvents();
  }, []);

  const loadAuditEvents = async () => {
    const events = await AuditLogger.getAllEvents();
    setAuditEvents(events);
  };

  const handleClearAudit = async () => {
    if (confirm('Clear local inference audit logs?')) {
      await AuditLogger.clearAuditHistory();
      await loadAuditEvents();
    }
  };

  const handleEncryptedSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    setErrorMessage(null);
    try {
      const result = await syncEncryptedVault();
      setSyncMessage(`Encrypted sync complete for ${result.userEmail || 'your Google account'} · ${result.uploaded} uploaded · ${result.downloaded} received.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Encrypted sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleExportFullEncryptedVault = async () => {
    try {
      const backup = await vault.exportFullEncryptedBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mindvault_full_backup_${Date.now()}.mvault.json`;
      a.click();
      URL.revokeObjectURL(url);

      setExportMessage(`Exported ${backup.records.length} encrypted records with SHA-256 digest.`);
      setTimeout(() => setExportMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Export failed');
      setTimeout(() => setErrorMessage(null), 4000);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.size > 50 * 1024 * 1024) {
        throw new Error('Backup files must be 50 MB or smaller.');
      }
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const backup: FullEncryptedBackup = await vault.validateFullEncryptedBackup(parsed);

      const confirmed = window.confirm(
        `Restore ${backup.records.length} encrypted memories and ${backup.relationships.length} relationships?\n\n` +
        'This permanently replaces the vault currently stored in this browser. Your current vault is not merged. ' +
        'After restore, unlock using the passphrase for the backup.'
      );
      if (!confirmed) return;

      await vault.importFullEncryptedBackup(backup);
      onVaultRestored?.(backup.vaultMeta);

      setExportMessage(`Restored ${backup.records.length} encrypted memories. Vault locked; unlock with the backup passphrase.`);
      setTimeout(() => setExportMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(`Import error: ${err.message}`);
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
      <section className="rounded-2xl border border-vault-electric/20 bg-midnight-900 p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Cloud className="h-4 w-4 text-vault-electricLight"/>Encrypted cross-device sync</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">Optional Google sign-in. Only encrypted memory records and passphrase-wrapped vault metadata are sent to your user-scoped Firestore path. Notes, keys, and recovery verifier stay off the wire. App Check must be registered for this web app; a site key alone does not prove attestation.</p>
            <p className="mt-1 text-[11px] text-slate-500">Sync currently merges the newest version per record. Deletions and relationship links are not synchronized.</p>
          </div>
          <button type="button" onClick={handleEncryptedSync} disabled={!isCloudConfigured() || syncing} className="inline-flex items-center gap-2 rounded-xl border border-vault-electric/30 bg-vault-electric/10 px-3.5 py-2 text-xs font-medium text-vault-electricLight disabled:cursor-not-allowed disabled:opacity-40">
            <Cloud className="h-3.5 w-3.5"/>{syncing ? 'Signing in & syncing…' : 'Sign in & sync ciphertext'}
          </button>
        </div>
        {(!isCloudConfigured()) && <p className="mt-3 text-[11px] text-amber-300">Disabled: configure real Firebase web settings and the reCAPTCHA Enterprise site key first. App Check registration and Firebase Auth/Firestore enablement are still required in the console.</p>}
        {syncMessage && <p role="status" className="mt-3 text-xs text-emerald-300">{syncMessage}</p>}
        {errorMessage && <p role="alert" className="mt-3 text-xs text-rose-300">{errorMessage}</p>}
      </section>

      {/* Hardware & On-Device AI Capability Card */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center space-x-2">
            <Cpu className="w-4 h-4 text-vault-electricLight" />
            <h3 className="text-sm font-semibold text-white">Device Capability Inspection</h3>
          </div>
          {onOpenPreflight && (
            <button
              onClick={onOpenPreflight}
              className="px-3 py-1.5 rounded-lg text-xs font-mono font-medium text-vault-electricLight hover:text-white bg-midnight-950 hover:bg-midnight-800 border border-midnight-700 flex items-center space-x-1.5 transition-colors"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Run Runtime Readiness Check</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Browser & OS</span>
            <div className="font-semibold text-slate-200 mt-0.5">{capabilities?.browser || 'Unknown'}</div>
            <div className="text-[11px] text-slate-400">{capabilities?.os}</div>
          </div>

          <div className="p-3 rounded-xl bg-midnight-950 border border-midnight-800">
            <span className="text-[10px] font-mono text-slate-500 uppercase">Chrome Prompt API Availability</span>
            <div className="font-semibold text-slate-200 mt-0.5">
              {capabilities?.promptApiAvailable ? 'Detected' : 'Not detected'}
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
            <div className="font-semibold text-vault-electricLight mt-0.5">Firebase SDK dependency v12.5.0</div>
            <div className="text-[11px] text-slate-400">
              Firebase: {isFirebaseConfigured() ? 'configured' : 'not configured'} · App Check: {isCloudConfigured() ? 'site key configured; attestation not verified' : 'not configured'}
            </div>
          </div>
        </div>
      </div>

      {/* Inference Audit Log Card */}
      <section aria-labelledby="hybrid-ledger-title" className="rounded-2xl border border-vault-electric/25 bg-midnight-900 p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 id="hybrid-ledger-title" className="text-sm font-semibold text-white">Hybrid Ledger</h3><p className="mt-1 text-[11px] text-slate-400">Computed from persisted audit events and currently unlocked notes. Model percentages exclude deterministic offline-helper runs.</p></div>{ledger.demoDataPresent && <span className="rounded-full border border-amber-300/30 px-2 py-1 text-[10px] text-amber-200">StudyFlow demo data included</span>}</div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {[
            ['AI calls reported by SDK', String(ledger.sdkCalls)],
            ['On-device share', `${ledger.onDevicePercent}%`],
            ['Cloud share', `${ledger.cloudPercent}%`],
            ['Median on-device latency', ledger.medianOnDeviceLatencyMs === null ? '—' : `${ledger.medianOnDeviceLatencyMs}ms`],
            ['Median cloud latency', ledger.medianCloudLatencyMs === null ? '—' : `${ledger.medianCloudLatencyMs}ms`],
            ['Median offline helper latency', ledger.medianOfflineHelperLatencyMs === null ? '—' : `${ledger.medianOfflineHelperLatencyMs}ms`],
            ['Tasks kept local', String(ledger.cloudCallsAvoided)],
            ['Capsule excerpts sent', String(ledger.capsuleExcerptsSent)],
            ['Capsule payload bytes sent', formatByteCount(ledger.capsulePayloadBytesSent)],
            ['Notes marked local-only', String(ledger.localOnlyNotes)],
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-midnight-800 bg-midnight-950 p-3"><p className="text-[9px] uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-200">{value}</p></div>)}
        </div>
        <p className="mt-3 text-[10px] text-slate-500">Capsule bytes count the UTF-8 JSON payload recorded for successful cloud inference, excluding transport overhead. Cleared audit history is no longer counted.</p>
      </section>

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

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.mvault"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 flex items-center space-x-1 border border-midnight-700"
              title="Validate and restore an encrypted vault backup; restore replaces this browser's current vault"
            >
              <Upload className="w-3.5 h-3.5 text-vault-electricLight" />
              <span>Import Encrypted Vault</span>
            </button>
            <button
              onClick={handleExportFullEncryptedVault}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 flex items-center space-x-1 border border-midnight-700"
              title="Export complete encrypted database"
            >
              <Download className="w-3.5 h-3.5 text-vault-violetLight" />
              <span>Export Full Vault (.mvault)</span>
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

        {errorMessage && (
          <div className="p-2.5 rounded-xl bg-vault-rose/10 border border-vault-rose/30 text-vault-rose text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4" />
            <span>{errorMessage}</span>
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
                  <th className="py-2 px-3">Route explanation</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-midnight-800/60">
                {auditEvents.slice(0, 30).map(evt => (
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
                    <td className="py-2.5 px-3 max-w-xs whitespace-normal text-slate-400">{evt.routeReason || 'Not recorded (older request)'}</td>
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
