import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, LockKeyhole, ShieldCheck } from 'lucide-react';
import { CapsuleBuilder, type ExcerptItem } from '../../capsule/capsuleBuilder';
import { CapsuleGuard } from '../../capsule/capsuleGuard';
import { HybridRouter } from '../../ai/hybridRouter';
import { isCloudConfigured } from '../../config/firebaseStatus';
import { redactIdentifiersLocally } from '../../ai/privacyRouter';
import { verifySecondOpinionClaims, type VerifiedSecondOpinionClaim } from '../../receipts/secondOpinionVerifier';
import type { ContextCapsule, InferenceSource, Memory, MemoryReceipt } from '../../types';

interface Props {
  question: string;
  localReceipt: MemoryReceipt;
  sourceMemories: Memory[];
  localSource: InferenceSource;
  disabledReason?: string;
}

function sourceLabel(source: InferenceSource): string {
  if (source === 'SDK_REPORTED_ON_DEVICE') return 'SDK_REPORTED_ON_DEVICE';
  if (source === 'SDK_REPORTED_IN_CLOUD') return 'SDK_REPORTED_IN_CLOUD';
  if (source === 'STRICT_ROUTE_SUCCESS') return 'Offline rule processor';
  return 'Local execution · SDK source unreported';
}

export const SecondOpinionPanel: React.FC<Props> = ({ question, localReceipt, sourceMemories, localSource, disabledReason }) => {
  const [capsule, setCapsule] = useState<ContextCapsule | null>(null);
  const [items, setItems] = useState<ExcerptItem[]>([]);
  const [claims, setClaims] = useState<VerifiedSecondOpinionClaim[] | null>(null);
  const [cloudSource, setCloudSource] = useState<InferenceSource | null>(null);
  const [cloudDuration, setCloudDuration] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const cloudConfigured = isCloudConfigured();
  const blocked = Boolean(disabledReason || blockedReason || !cloudConfigured || !localReceipt.query);
  const unavailableReason = disabledReason || blockedReason || (!cloudConfigured
    ? 'Cloud is disabled until Firebase web configuration, a reCAPTCHA Enterprise site key, and registered App Check attestation are available.'
    : !capsule ? 'Review and approve capsule excerpts before requesting a cloud second opinion.' : null);

  const buildCapsule = async () => {
    setMessage(null);
    setClaims(null);
    const candidates = sourceMemories.filter(memory => !memory.localOnly).slice(0, 4).map(memory => {
      const redacted = redactIdentifiersLocally(memory.content);
      return { memory: { ...memory, content: redacted.text }, reason: `Retrieved locally for this question${redacted.count ? ` · ${redacted.count} identifier(s) redacted on-device` : ''}` };
    });
    if (candidates.length === 0) {
      setMessage('No cloud-eligible notes were found for this question.');
      return;
    }
    const built = await CapsuleBuilder.createDraftCapsule(question, candidates, 1800);
    setCapsule(built.capsule);
    setItems(built.excerptItems);
  };

  const updateItems = async (nextItems: ExcerptItem[]) => {
    if (!capsule) return;
    const selectedExcerpts = nextItems.map(item => item.excerpt);
    const selectedMemoryIds = nextItems.map(item => item.memoryId);
    const payloadDigest = await CapsuleBuilder.computePayloadDigest(question, selectedExcerpts, selectedMemoryIds);
    setItems(nextItems);
    setCapsule({ ...capsule, selectedExcerpts, selectedMemoryIds, payloadDigest, approvedAt: undefined, status: 'awaiting_approval' });
  };

  const approve = async () => {
    if (!capsule) return;
    try {
      const approved = await CapsuleGuard.approveCapsule(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds);
      setCapsule(approved);
      setMessage('Reviewed excerpts approved and SHA-256 locked.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Capsule approval failed.');
    }
  };

  const askCloud = async () => {
    if (!capsule || capsule.status !== 'approved' || blocked) return;
    setBusy(true);
    setMessage(null);
    setClaims(null);
    setBlockedReason(null);
    try {
      const response = await HybridRouter.route<{ claims: { text: string; quote: string; noteId: string }[] }>({
        taskType: 'SECOND_OPINION',
        input: { question, contextExcerpts: capsule.selectedExcerpts },
        mode: 'CLOUD_AFTER_APPROVAL',
        contextCapsule: capsule,
        relatedMemoryIds: capsule.selectedMemoryIds,
      });
      if (!response.success || !response.data) {
        const reason = response.error || 'Cloud second opinion was not available.';
        if (/app check|firebase.*not configured|attestation/i.test(reason)) setBlockedReason('Cloud is disabled: configure Firebase and register/enforce real App Check for this web app. Your local answer and receipts remain available.');
        else setMessage(reason);
        return;
      }
      setClaims(await verifySecondOpinionClaims(response.data.claims, capsule, sourceMemories));
      setCloudSource(response.source);
      setCloudDuration(response.durationMs);
      setMessage(response.routeReason || 'Approved capsule used for cloud second opinion.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Cloud request failed.';
      if (/app check|firebase.*not configured|attestation/i.test(reason)) setBlockedReason('Cloud is disabled: configure Firebase and register/enforce real App Check for this web app. Your local answer and receipts remain available.');
      else setMessage(reason);
    } finally {
      setBusy(false);
    }
  };

  return <section aria-labelledby="second-opinion-title" className="rounded-2xl border border-vault-electric/20 bg-midnight-900 p-4 shadow-lg space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 id="second-opinion-title" className="text-sm font-semibold text-white">Hybrid Trust · Second Opinion</h3><p className="mt-1 text-[11px] text-slate-400">Local answer first, with evidence. Cloud is a separate, user-approved comparison.</p></div>
      <span className="rounded-full border border-emerald-400/25 bg-emerald-400/5 px-2.5 py-1 text-[10px] font-mono text-emerald-200">{sourceLabel(localSource)}</span>
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      <article className="min-w-0 rounded-xl border border-midnight-700 bg-midnight-950 p-3">
        <h4 className="text-xs font-semibold text-vault-electricLight">Local answer + receipt</h4>
        <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-200">{localReceipt.answerText}</p>
        <p className="mt-2 text-[10px] text-slate-500">{localReceipt.claims.filter(claim => claim.evidence.length > 0).length} claim(s) have exact local source receipts.</p>
      </article>
      <article className="min-w-0 rounded-xl border border-midnight-700 bg-midnight-950 p-3">
        <div className="flex items-center gap-2"><Cloud className="h-3.5 w-3.5 text-vault-electricLight"/><h4 className="text-xs font-semibold text-vault-electricLight">Cloud second opinion</h4>{cloudSource && <span className="ml-auto text-[10px] font-mono text-slate-400">{sourceLabel(cloudSource)} · {cloudDuration}ms</span>}</div>
        {!capsule && <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={buildCapsule} disabled={blocked} className="rounded-lg border border-vault-electric/30 px-3 py-2 text-xs text-vault-electricLight hover:bg-vault-electric/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric disabled:opacity-40">Prepare reviewed capsule</button><button type="button" disabled aria-describedby="second-opinion-disabled-reason" className="rounded-lg border border-midnight-700 px-3 py-2 text-xs text-slate-500 disabled:opacity-60">Get a second opinion from cloud</button></div>}
        {capsule && <>
          <p className="mt-2 text-[10px] text-slate-400">Review and edit every excerpt. Capsule digest is recalculated on each change.</p>
          <div className="mt-2 space-y-2">{items.map((item, index) => <label key={`${item.memoryId}-${index}`} className="block text-[10px] text-slate-400">Note {item.title}
            <textarea aria-label={`Review excerpt from ${item.title}`} value={item.excerpt} onChange={e => { const next = [...items]; next[index] = { ...item, excerpt: e.target.value }; void updateItems(next); }} rows={3} className="mt-1 w-full rounded-lg border border-midnight-700 bg-midnight-900 p-2 text-[11px] text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric" />
            <button type="button" onClick={() => void updateItems(items.filter((_, i) => i !== index))} className="mt-1 rounded px-2 py-1 text-[10px] text-slate-400 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Remove excerpt</button>
          </label>)}</div>
          <p className="break-all text-[9px] text-slate-500">SHA-256: {capsule.payloadDigest}</p>
          {capsule.status !== 'approved' ? <button type="button" onClick={() => void approve()} disabled={items.length === 0} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"><ShieldCheck className="mr-1 inline h-3.5 w-3.5"/>Approve reviewed excerpts</button> : <span className="text-[10px] text-emerald-200"><CheckCircle2 className="mr-1 inline h-3 w-3"/>Approved · digest locked</span>}
          <button type="button" onClick={askCloud} disabled={blocked || busy || capsule.status !== 'approved'} className="ml-2 rounded-lg border border-vault-electric/30 bg-vault-electric/10 px-3 py-2 text-xs text-vault-electricLight disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">{busy ? 'Checking with cloud…' : 'Get a second opinion from cloud'}</button>
        </>}
      </article>
    </div>
    {unavailableReason && <p id="second-opinion-disabled-reason" role="status" className="flex items-start gap-2 text-[11px] text-amber-200"><LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0"/>{unavailableReason}</p>}
    {message && <p role="status" className="text-[11px] text-slate-400">{message}</p>}
    {claims && <section className="space-y-2" aria-live="polite">
      <p className="text-xs font-semibold text-white">{claims.filter(claim => claim.verified).length} of {claims.length} cloud claims verified against the reviewed excerpts.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <article className="rounded-xl border border-midnight-700 bg-midnight-950 p-3"><h4 className="text-xs font-semibold text-vault-electricLight">Local answer</h4><p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">{localReceipt.answerText}</p><div className="mt-3 space-y-2">{localReceipt.claims.map(claim => <p key={claim.id} className="border-l border-vault-electric/30 pl-2 text-[11px] text-slate-400">{claim.text}</p>)}</div></article>
        <article className="rounded-xl border border-midnight-700 bg-midnight-950 p-3"><h4 className="text-xs font-semibold text-vault-electricLight">Cloud claims · checked against capsule</h4><div className="mt-2 space-y-2">{claims.map((claim, index) => <article key={`${claim.noteId}-${index}`} className={`rounded-xl border p-3 ${claim.verified ? 'border-emerald-400/20 bg-emerald-400/5' : 'border-rose-400/30 bg-rose-400/10'}`}>
        <p className="text-xs text-slate-100">{claim.text}</p>
        <p className={`mt-1 text-[10px] font-semibold ${claim.verified ? 'text-emerald-200' : 'text-rose-200'}`}>{claim.verified ? 'Verified in your notes' : 'Not backed by your notes'}</p>
        <blockquote className="mt-1 border-l border-slate-600 pl-2 text-[10px] text-slate-400">“{claim.quote}”</blockquote>
        {claim.evidence && <p className="mt-1 text-[9px] text-slate-500">{claim.noteId} · offsets [{claim.evidence.startOffset}, {claim.evidence.endOffset}] · SHA-256 {claim.evidence.quoteHash.slice(0, 16)}…</p>}
        {!claim.verified && <p className="mt-1 flex items-center gap-1 text-[10px] text-rose-200"><AlertTriangle className="h-3 w-3"/>Cloud-added claim is unsupported by the approved excerpt.</p>}
      </article>)}</div></article>
      </div>
    </section>}
  </section>;
};
