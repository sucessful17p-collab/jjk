import React, { useState } from 'react';
import {
  Sparkles,
  Shield,
  CheckCircle2,
  Lock,
  Hash,
  AlertCircle,
  X,
  Send,
  Trash2,
  FileText,
  Clock,
  EyeOff,
  Edit2
} from 'lucide-react';
import { CapsuleBuilder, type ExcerptItem } from '../../capsule/capsuleBuilder';
import { CapsuleGuard } from '../../capsule/capsuleGuard';
import { HybridRouter } from '../../ai/hybridRouter';
import { isCloudConfigured } from '../../config/firebaseStatus';
import { redactIdentifiersLocally } from '../../ai/privacyRouter';
import type { Memory, ContextCapsule } from '../../types';

interface CapsuleModalProps {
  memories: Memory[];
  initialMemoryIds?: string[];
  onSynthesisComplete?: (result: any) => void;
}

export const CapsuleModal: React.FC<CapsuleModalProps> = ({
  memories,
  initialMemoryIds,
  onSynthesisComplete,
}) => {
  const [purpose, setPurpose] = useState('Synthesize project milestones and privacy architecture');
  const [activeCapsule, setActiveCapsule] = useState<ContextCapsule | null>(null);
  const [excerptItems, setExcerptItems] = useState<ExcerptItem[]>([]);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesisResult, setSynthesisResult] = useState<any | null>(null);
  const [tamperSimulated, setTamperSimulated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previousDigest, setPreviousDigest] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editedText, setEditedText] = useState<string>('');
  const [redactionsApplied, setRedactionsApplied] = useState(0);
  const cloudConfigured = isCloudConfigured();

  // Generate draft capsule from candidate memories
  const handleBuildDraft = async () => {
    setErrorMsg(null);
    setSynthesisResult(null);

    // Pick 3 candidate memories relevant to purpose
    const preferred = new Set(initialMemoryIds || []);
    const ordered = preferred.size ? [...memories.filter(memory => preferred.has(memory.id)), ...memories.filter(memory => !preferred.has(memory.id))] : memories;
    let redactionCount = 0;
    const safePurpose = redactIdentifiersLocally(purpose);
    redactionCount += safePurpose.count;
    if (safePurpose.text !== purpose) setPurpose(safePurpose.text);
    const candidates = ordered.slice(0, 3).map(m => {
      const safeContent = redactIdentifiersLocally(m.content);
      redactionCount += safeContent.count;
      return {
        memory: { ...m, content: safeContent.text },
        reason: `Contains relevant keywords regarding ${m.tags.join(', ') || 'project requirements'}${safeContent.count ? ` · ${safeContent.count} private identifier(s) redacted locally` : ''}.`,
      };
    });

    if (candidates.length === 0) {
      setErrorMsg('No memories available to synthesize.');
      return;
    }

    const { capsule, excerptItems: items } = await CapsuleBuilder.createDraftCapsule(
      purpose,
      candidates
    );

    setActiveCapsule(capsule);
    setExcerptItems(items);
    setRedactionsApplied(redactionCount);
  };

  const handleRemoveExcerpt = async (index: number) => {
    if (!activeCapsule) return;
    setPreviousDigest(activeCapsule.payloadDigest);
    const updatedItems = excerptItems.filter((_, i) => i !== index);
    const updatedExcerpts = updatedItems.map(i => i.excerpt);
    const updatedMemoryIds = updatedItems.map(i => i.memoryId);

    const newDigest = await CapsuleBuilder.computePayloadDigest(
      purpose,
      updatedExcerpts,
      updatedMemoryIds
    );

    setActiveCapsule({
      ...activeCapsule,
      selectedExcerpts: updatedExcerpts,
      selectedMemoryIds: updatedMemoryIds,
      payloadDigest: newDigest,
      status: 'awaiting_approval',
    });
    setExcerptItems(updatedItems);
  };

  const handleSaveEditedExcerpt = async (index: number) => {
    if (!activeCapsule) return;
    setPreviousDigest(activeCapsule.payloadDigest);
    const updatedItems = [...excerptItems];
    updatedItems[index].excerpt = editedText;
    const updatedExcerpts = updatedItems.map(i => i.excerpt);

    const newDigest = await CapsuleBuilder.computePayloadDigest(
      purpose,
      updatedExcerpts,
      activeCapsule.selectedMemoryIds
    );

    setActiveCapsule({
      ...activeCapsule,
      selectedExcerpts: updatedExcerpts,
      payloadDigest: newDigest,
      status: 'awaiting_approval',
    });
    setExcerptItems(updatedItems);
    setEditingIndex(null);
  };

  const handleApproveCapsule = async () => {
    if (!activeCapsule) return;
    try {
      const approved = await CapsuleGuard.approveCapsule(
        activeCapsule,
        activeCapsule.selectedExcerpts,
        activeCapsule.selectedMemoryIds
      );
      setActiveCapsule(approved);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleExecuteCloudSynthesis = async () => {
    if (!activeCapsule) return;
    setIsSynthesizing(true);
    setErrorMsg(null);

    try {
      let capsuleToTransmit = activeCapsule;

      if (tamperSimulated) {
        // Simulate unauthorized modification of capsule payload after approval
        capsuleToTransmit = {
          ...activeCapsule,
          selectedExcerpts: [...activeCapsule.selectedExcerpts, 'UNAUTHORIZED_INJECTED_NOTE_SECRET'],
        };
      }

      const res = await HybridRouter.route({
        taskType: 'SYNTHESIZE_MEMORIES',
        input: {
          topic: purpose,
          excerpts: capsuleToTransmit.selectedExcerpts,
        },
        mode: 'CLOUD_AFTER_APPROVAL',
        contextCapsule: capsuleToTransmit,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Cloud reasoning failed.');
      } else {
        setSynthesisResult(res);
        onSynthesisComplete?.(res.data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Execution exception');
    } finally {
      setIsSynthesizing(false);
    }
  };

  return (
    <div className="space-y-5">
      <p className="rounded-xl border border-emerald-400/15 bg-emerald-400/5 px-3 py-2 text-[11px] text-slate-400">Capsule draft masks obvious emails, phone numbers, and credential-shaped values on this device. Health, journal, and other sensitive content remains local-only and is blocked from cloud routing.</p>
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center space-x-2 mb-2">
          <Sparkles className="w-4 h-4 text-vault-violetLight" />
          <h3 className="text-sm font-semibold text-white">Private Context Capsule</h3>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Cloud reasoning requires an explicit Context Capsule. MINDVAULT searches locally, extracts the smallest useful excerpts, and gives you total veto authority before generating a locked SHA-256 payload digest.
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Synthesis Objective / Purpose
            </label>
            <input
              type="text"
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-midnight-950 border border-midnight-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet font-sans"
              placeholder="Enter complex multi-memory synthesis query..."
            />
          </div>

          <div className="flex items-center space-x-3 pt-1">
            <button
              onClick={handleBuildDraft}
              className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-vault-violet hover:bg-vault-violet/90 active:scale-95 transition-all shadow-md shadow-vault-violet/20 flex items-center space-x-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Construct Context Preview</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-vault-rose/10 border border-vault-rose/30 text-vault-rose text-xs flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Security / Validation Error:</span>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Capsule Preview & Approval Modal */}
      {activeCapsule && (
        <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-midnight-800">
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-mono text-slate-400">Capsule ID:</span>
                <span className="text-xs font-mono text-vault-violetLight">{activeCapsule.id}</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">Purpose: <strong>{activeCapsule.purpose}</strong></p>
              {redactionsApplied > 0 && <p className="mt-1 text-[11px] text-emerald-300">{redactionsApplied} obvious identifier(s) masked on-device before review. Check each excerpt before approving.</p>}
            </div>

            <div className="flex items-center space-x-2">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                  activeCapsule.status === 'approved'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}
              >
                Status: {activeCapsule.status.toUpperCase()}
              </span>
            </div>
          </div>

          {/* Excerpts candidate list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Extracted Excerpts Leaving Device ({excerptItems.length})
              </h4>
              <span className="text-[11px] text-slate-500">Prune any unwanted sentence before approval</span>
            </div>

            {excerptItems.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 font-mono text-[11px]">
                    <span className="text-vault-violetLight font-semibold">{item.title}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-500 italic">{item.reason}</span>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        setEditingIndex(editingIndex === idx ? null : idx);
                        setEditedText(item.excerpt);
                      }}
                      className="text-slate-400 hover:text-white p-1 rounded hover:bg-midnight-900"
                      title="Edit / redact text in this excerpt"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleRemoveExcerpt(idx)}
                      className="text-slate-500 hover:text-vault-rose p-1 rounded hover:bg-midnight-900"
                      title="Remove this excerpt from transmission"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {editingIndex === idx ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      value={editedText}
                      onChange={e => setEditedText(e.target.value)}
                      rows={3}
                      className="w-full p-2 rounded-lg bg-midnight-900 border border-midnight-700 text-xs text-white focus:outline-none focus:border-vault-violet font-sans leading-relaxed"
                    />
                    <div className="flex justify-end space-x-2">
                      <button
                        onClick={() => setEditingIndex(null)}
                        className="px-2.5 py-1 rounded text-[11px] text-slate-400 bg-midnight-900"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleSaveEditedExcerpt(idx)}
                        className="px-2.5 py-1 rounded text-[11px] font-medium text-white bg-vault-violet"
                      >
                        Apply Redaction & Re-hash
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-300 leading-relaxed font-sans">{item.excerpt}</p>
                )}
              </div>
            ))}
          </div>

          {/* Payload Digest Box with Diff */}
          <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2 font-mono text-[11px]">
                <Hash className="w-3.5 h-3.5 text-vault-electricLight" />
                <span className="text-slate-400">Current Payload Digest:</span>
                <code className="text-emerald-400 font-bold">{activeCapsule.payloadDigest}</code>
              </div>

              {activeCapsule.approvedAt && (
                <div className="flex items-center space-x-1 font-mono text-[11px] text-emerald-400">
                  <Clock className="w-3 h-3" />
                  <span>Approved at {new Date(activeCapsule.approvedAt).toLocaleTimeString()}</span>
                </div>
              )}
            </div>

            {previousDigest && previousDigest !== activeCapsule.payloadDigest && (
              <div className="p-2 rounded-lg bg-midnight-900 border border-midnight-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                <span>Previous Digest: <del className="text-slate-500">{previousDigest.slice(0, 24)}...</del></span>
                <span className="text-vault-violetLight">Digest updated in real-time</span>
              </div>
            )}
          </div>

          {/* Tamper testing simulation checkbox */}
          <div className="pt-1 flex items-center space-x-2 text-xs text-slate-400">
            <input
              type="checkbox"
              id="tamperSim"
              checked={tamperSimulated}
              onChange={e => setTamperSimulated(e.target.checked)}
              className="rounded bg-midnight-950 border-midnight-700 text-vault-rose focus:ring-0"
            />
            <label htmlFor="tamperSim" className="cursor-pointer">
              Simulate Post-Approval Payload Modification (Tests Hash Tamper Verification)
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-midnight-800">
            {activeCapsule.status !== 'approved' ? (
              <button
                onClick={handleApproveCapsule}
                className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 transition-colors flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve Exact Excerpts & Lock Hash</span>
              </button>
            ) : (
              <button
                onClick={handleExecuteCloudSynthesis}
            disabled={isSynthesizing || !cloudConfigured}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-gradient-to-r from-vault-violet to-vault-electric hover:opacity-90 active:scale-95 disabled:opacity-40 transition-all shadow-md shadow-vault-violet/20 flex items-center space-x-1.5"
              >
                <Send className="w-3.5 h-3.5" />
            <span>{isSynthesizing ? 'Executing Firebase AI Logic...' : cloudConfigured ? 'Transmit Approved Capsule to Cloud AI' : 'Cloud Setup Required'}</span>
              </button>
            )}
          </div>
          {!cloudConfigured && activeCapsule.status === 'approved' && (
            <p role="status" className="text-right text-[11px] text-amber-300">
              Cloud inference is unavailable until Firebase web app settings and a reCAPTCHA Enterprise site key are configured. Attestation is checked when a request is made.
            </p>
          )}
        </div>
      )}

      {/* Synthesis Result */}
      {synthesisResult && (
        <div className="bg-midnight-900 border border-emerald-500/30 rounded-2xl p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-midnight-800">
            <h4 className="text-xs font-semibold text-white flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Cloud AI Synthesis Result</span>
            </h4>
            <div className="flex items-center space-x-2 text-[11px] font-mono text-slate-400">
              <span className="text-emerald-400">{synthesisResult.source}</span>
              <span>·</span>
              <span>{synthesisResult.modelIdentifier}</span>
              <span>·</span>
              <span>{synthesisResult.durationMs}ms</span>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">Route: {synthesisResult.routeReason || 'User-approved context capsule sent to cloud.'}</p>

          <p className="text-xs text-slate-200 leading-relaxed font-sans">
            {synthesisResult.data.synthesis}
          </p>

          {synthesisResult.data.discoveredConnections?.length > 0 && (
            <div className="space-y-1 pt-1">
              <span className="text-[11px] font-mono text-vault-violetLight uppercase">Discovered Connections:</span>
              <ul className="list-disc list-inside text-xs text-slate-300 space-y-0.5">
                {synthesisResult.data.discoveredConnections.map((conn: string, i: number) => (
                  <li key={i}>{conn}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
