import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Tag,
  Save,
  CheckCircle,
  Cpu,
  CornerDownLeft,
  X,
  FileText
} from 'lucide-react';
import { memoryRepo } from '../../db/memoryRepo';
import { db } from '../../db/database';
import { getRoutingThreshold } from '../../config/routingConfig';
import { hasSensitiveIndicators } from '../../ai/privacyRouter';
import { searchIndex } from '../../search/indexer';
import { HybridRouter } from '../../ai/hybridRouter';
import type { CaptureProvenance, Memory } from '../../types';

function inferenceLabel(source: import('../../types').InferenceSource): string {
  if (source === 'SDK_REPORTED_ON_DEVICE') return 'SDK_REPORTED_ON_DEVICE';
  if (source === 'SDK_REPORTED_IN_CLOUD') return 'SDK_REPORTED_IN_CLOUD';
  if (source === 'STRICT_ROUTE_SUCCESS') return 'Offline rule processor';
  return 'Local execution · SDK source unreported';
}

interface SmartCaptureProps {
  onMemoryCreated: (mem: Memory) => void;
}

export const SmartCapture: React.FC<SmartCaptureProps> = ({ onMemoryCreated }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [studySummary, setStudySummary] = useState<string | null>(null);
  const [actionItems, setActionItems] = useState<string[]>([]);
  const [markLocalOnly, setMarkLocalOnly] = useState(false);
  const [captureProvenance, setCaptureProvenance] = useState<CaptureProvenance | null>(null);
  const [captureSummary, setCaptureSummary] = useState<string | null>(null);
  const sensitiveDetected = hasSensitiveIndicators(`${title}\n${content}\n${captureProvenance?.sourceUrl || ''}\n${captureProvenance?.reason || ''}`);
  const relatedMemories = useMemo(() => {
    const query = `${title} ${content}`.trim();
    if (query.length < 28) return [];
    return searchIndex.search(query, 3)
      .filter(result => result.matchedTerms.length > 0 && result.score >= 0.5);
  }, [title, content]);

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/[^\w-]/g, '');
    if (clean && !tags.includes(clean)) {
      setTags([...tags, clean]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!content.trim()) return;

    const finalTitle = title.trim() || content.trim().slice(0, 45) + (content.length > 45 ? '...' : '');

    try {
      const memory = await memoryRepo.createMemory(
        finalTitle,
        content.trim(),
        tags,
        markLocalOnly || sensitiveDetected,
        captureProvenance ? { ...captureProvenance, localSummary: captureSummary || undefined } : undefined,
      );
      if (content.trim().length > getRoutingThreshold().maxOnDeviceChars) {
        await db.deferredEnrichment.put({ memoryId: memory.id, queuedAt: Date.now(), state: navigator.onLine ? 'READY_FOR_REVIEW' : 'WAITING_FOR_CONNECTION' });
      }
      searchIndex.indexMemory(memory);
      onMemoryCreated(memory);

      setTitle('');
      setContent('');
      setTags([]);
      setMarkLocalOnly(false);
      setCaptureProvenance(null);
      setCaptureSummary(null);
      setSaveSuccessMsg('Saved. You can return to this thought whenever you need it.');
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err: any) {
      console.error('Failed to save memory', err);
    }
  };

  const importWebCapture = async () => {
    setIsProcessingAI(true);
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard import requires a secure HTTPS page and browser clipboard permission.');
      const raw = await navigator.clipboard.readText();
      const value = JSON.parse(raw) as Record<string, unknown>;
      if (value.kind !== 'mindvault-web-capture' || value.version !== 1) throw new Error('Clipboard does not contain a MindVault web capture. Use the Focus Capture extension first.');
      const excerpt = typeof value.excerpt === 'string' ? value.excerpt.trim() : '';
      const sourceUrl = typeof value.sourceUrl === 'string' ? value.sourceUrl : '';
      const reason = typeof value.reason === 'string' ? value.reason.trim() : '';
      const sourceTitle = typeof value.sourceTitle === 'string' ? value.sourceTitle.trim().slice(0, 300) : '';
      const capturedAt = typeof value.capturedAt === 'number' && Number.isFinite(value.capturedAt) ? value.capturedAt : 0;
      const parsedUrl = new URL(sourceUrl);
      if (!excerpt || excerpt.length > 8000 || !reason || !sourceTitle || !capturedAt || !['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Capture is incomplete or invalid. Capture a highlighted passage and include a reason.');
      }
      const provenance: CaptureProvenance = {
        type: 'webpage',
        sourceUrl: parsedUrl.href,
        sourceTitle,
        excerpt,
        capturedAt,
        reason,
        captureSignal: 'highlighted_selection',
        excerptTruncated: value.excerptTruncated === true,
      };
      setTitle(sourceTitle);
      setContent(excerpt);
      setCaptureProvenance(provenance);
      setCaptureSummary(null);
      setAiMessage('Classifying and summarizing this excerpt locally…');
      const [summary, tagResult] = await Promise.all([
        HybridRouter.route<{ summary: string }>({ taskType: 'SUMMARIZE_NOTE', input: { content: excerpt }, mode: 'LOCAL_ONLY' }),
        HybridRouter.route<{ tags: string[] }>({ taskType: 'EXTRACT_TAGS', input: { content: excerpt }, mode: 'LOCAL_ONLY' }),
      ]);
      if (summary.success && summary.data?.summary) setCaptureSummary(summary.data.summary);
      if (tagResult.success && tagResult.data?.tags) setTags(tagResult.data.tags);
      const sources = [summary, tagResult].filter(result => result.success).map(result => result.modelIdentifier);
      setAiMessage(`Local capture analysis complete (${sources.join(' + ') || 'local fallback'}). Review the excerpt, tags, and summary before saving.`);
      setTimeout(() => setAiMessage(null), 6000);
    } catch (error) {
      setAiMessage(error instanceof Error ? error.message : 'Could not import the web capture.');
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Local On-Device AI Actions
  const handleSuggestTitle = async () => {
    if (!content.trim()) return;
    setIsProcessingAI(true);
    setAiMessage('Generating on-device title suggestion...');
    try {
      const res = await HybridRouter.route<{ suggestedTitle: string }>({
        taskType: 'SUGGEST_TITLE',
        input: { content: content.trim() },
        mode: 'LOCAL_ONLY',
      });
      if (res.success && res.data?.suggestedTitle) {
        setTitle(res.data.suggestedTitle);
        setAiMessage(`${inferenceLabel(res.source)} · ${res.durationMs}ms · ${res.routeReason || 'Local-first privacy route'}`);
      }
    } catch (err) {
      setAiMessage('Could not generate title locally.');
    } finally {
      setIsProcessingAI(false);
      setTimeout(() => setAiMessage(null), 3500);
    }
  };

  const handleExtractTags = async () => {
    if (!content.trim()) return;
    setIsProcessingAI(true);
    setAiMessage('Extracting tags on-device...');
    try {
      const res = await HybridRouter.route<{ tags: string[] }>({
        taskType: 'EXTRACT_TAGS',
        input: { content: content.trim() },
        mode: 'LOCAL_ONLY',
      });
      if (res.success && res.data?.tags) {
        const merged = Array.from(new Set([...tags, ...res.data.tags]));
        setTags(merged);
        setAiMessage(`Extracted ${res.data.tags.length} tags · ${inferenceLabel(res.source)} · ${res.durationMs}ms · ${res.routeReason || 'Local-first privacy route'}`);
      }
    } catch (err) {
      setAiMessage('Local tag extraction failed.');
    } finally {
      setIsProcessingAI(false);
      setTimeout(() => setAiMessage(null), 3500);
    }
  };

  const handleOfflineStudyTools = async () => {
    if (!content.trim()) return;
    setIsProcessingAI(true);
    setAiMessage('Running private offline study tools…');
    try {
      const [summary, actions] = await Promise.all([
        HybridRouter.route<{ summary: string }>({ taskType: 'SUMMARIZE_NOTE', input: { content: content.trim() }, mode: 'LOCAL_ONLY' }),
        HybridRouter.route<{ actionItems: string[] }>({ taskType: 'EXTRACT_ACTION_ITEMS', input: { content: content.trim() }, mode: 'LOCAL_ONLY' }),
      ]);
      if (summary.success && summary.data) setStudySummary(summary.data.summary);
      if (actions.success && actions.data) setActionItems(actions.data.actionItems);
      const outputs = [summary, actions].filter(result => result.success);
      const labels = [...new Set(outputs.map(result => inferenceLabel(result.source)))].join(' + ');
      setAiMessage(`${labels || 'Local processing'} · ${Math.max(...outputs.map(result => result.durationMs), 0)}ms · Notes are never uploaded by these tools.`);
    } finally {
      setIsProcessingAI(false);
    }
  };

  return (
      <div className="capture-panel bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <FileText className="w-4 h-4 text-vault-violetLight" />
          <h3 className="text-sm font-semibold text-white">Smart Capture</h3>
        </div>
        <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center space-x-1">
          <Cpu className="w-3 h-3" />
          <span>Local Storage Only</span>
        </span>
      </div>

      <div className="mb-4 rounded-xl border border-vault-electric/20 bg-vault-electric/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-vault-electricLight">Focused web capture</h4>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Highlight a passage, use the MindVault Focus Capture Chrome extension, add why it matters, then import it here. The excerpt stays in your clipboard until you import it.</p>
          </div>
          <button type="button" disabled={isProcessingAI} onClick={() => void importWebCapture()} className="rounded-lg border border-vault-electric/30 bg-midnight-950 px-3 py-2 text-xs font-semibold text-vault-electricLight hover:bg-vault-electric/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric disabled:opacity-50">
            {isProcessingAI ? 'Importing and analyzing locally…' : 'Import web capture from clipboard'}
          </button>
        </div>
      </div>

      {captureProvenance && <section className="mb-4 rounded-xl border border-vault-violet/25 bg-vault-violet/5 p-3 text-xs" aria-label="Web capture source details">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-vault-violetLight">Source captured {new Date(captureProvenance.capturedAt).toLocaleString()}</p>
          <a href={captureProvenance.sourceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex items-center gap-1 text-vault-electricLight underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Open source <FileText className="h-3 w-3"/></a>
        </div>
        <p className="mt-1 break-all text-[11px] text-slate-400">{captureProvenance.sourceTitle} · {captureProvenance.sourceUrl}</p>
        <p className="mt-2 text-slate-300"><span className="font-semibold">Why saved:</span> {captureProvenance.reason}</p>
        {captureProvenance.excerptTruncated && <p className="mt-1 text-amber-200">The selected passage was longer than 8,000 characters; the saved source excerpt is truncated.</p>}
        {captureSummary && <p className="mt-2 border-t border-vault-violet/15 pt-2 text-slate-300"><span className="font-semibold">Local summary:</span> {captureSummary}<span className="block mt-1 text-[10px] text-slate-500">AI interpretation for search; original selected excerpt remains below as source evidence.</span></p>}
      </section>}

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Title (optional, or click Suggest Title below)..."
            className="w-full px-3.5 py-2 rounded-xl bg-midnight-950 border border-midnight-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet"
          />
        </div>

        <label className="flex items-start gap-2 rounded-lg border border-midnight-800 bg-midnight-950/60 px-3 py-2 text-[11px] text-slate-400">
          <input type="checkbox" checked={markLocalOnly || sensitiveDetected} disabled={sensitiveDetected} onChange={e => setMarkLocalOnly(e.target.checked)} className="mt-0.5 accent-vault-violet" aria-label="Keep this note local-only" />
          <span><strong className="text-slate-200">Keep local-only.</strong> {sensitiveDetected ? 'Sensitive-content indicators were detected; this note will be marked local-only automatically.' : 'This note will be blocked from every cloud capsule.'}</span>
        </label>

        <div>
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            rows={4}
            placeholder="Capture an unfinished thought, decision, insight, or goal..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-950 border border-midnight-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet leading-relaxed resize-none"
            required
          />
        </div>

        {relatedMemories.length > 0 && (
          <section aria-label="Related memories" className="rounded-xl border border-vault-electric/20 bg-vault-electric/5 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-200">Earlier thoughts that may connect</h4>
                <p className="text-[11px] text-slate-500">Matched locally from your unlocked vault. Nothing is sent.</p>
              </div>
              <span className="text-[10px] font-mono text-vault-electricLight">{relatedMemories.length} found</span>
            </div>
            <div className="space-y-1.5">
              {relatedMemories.map(({ memory, matchedTerms, excerpt }) => (
                <article
                  key={memory.id}
                  className="w-full rounded-lg bg-midnight-950/70 px-3 py-2 text-left"
                >
                  <span className="block text-xs font-medium text-vault-electricLight">{memory.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{excerpt}</span>
                  <span className="mt-1 block text-[10px] font-mono text-slate-600">Matched: {matchedTerms.join(', ')}</span>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Tags input & chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {tags.map(tag => (
            <span
              key={tag}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs bg-midnight-800 border border-midnight-700 text-slate-300 font-mono"
            >
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                className="text-slate-500 hover:text-vault-rose"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          <div className="inline-flex items-center space-x-1">
            <input
              type="text"
              value={tagInput}
              onChange={e => setTagInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder="+ add tag"
              className="w-24 px-2 py-1 rounded-lg bg-midnight-950 border border-midnight-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-vault-violet font-mono"
            />
          </div>
        </div>

        {/* Notification banners */}
        {saveSuccessMsg && (
          <div role="status" aria-live="polite" className="save-confirmation p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center space-x-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
        )}

        {aiMessage && (
          <div role="status" aria-live="polite" className="p-2.5 rounded-xl bg-vault-violet/10 border border-vault-violet/30 text-vault-violetLight text-xs flex items-start space-x-2 font-mono">
            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{aiMessage}</span>
          </div>
        )}

        {(studySummary || actionItems.length > 0) && <section className="rounded-xl border border-vault-electric/20 bg-midnight-950/70 p-3 text-xs" aria-label="Local study results">
          {studySummary && <><h4 className="font-semibold text-vault-electricLight">Quick recap</h4><p className="mt-1 text-slate-300">{studySummary}</p></>}
          {actionItems.length > 0 && <><h4 className="mt-3 font-semibold text-vault-electricLight">Next steps found in your text</h4><ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">{actionItems.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></>}
          <p className="mt-2 text-[10px] text-slate-500">Review only; these suggestions are not saved into the note unless you copy them.</p>
        </section>}

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-midnight-800/80">
          <div className="flex items-center space-x-2">
            <button type="button" disabled={!content.trim() || isProcessingAI} onClick={handleOfflineStudyTools} className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-300 border border-midnight-700 disabled:opacity-40 transition-colors" title="Summarize and find explicitly stated next steps locally">
              <Sparkles className="h-3.5 w-3.5 text-vault-electricLight"/><span>Study Tools (Local)</span>
            </button>
            <button
              type="button"
              disabled={!content.trim() || isProcessingAI}
              onClick={handleSuggestTitle}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-300 hover:text-white border border-midnight-700 disabled:opacity-40 transition-colors"
              title="Runs on-device without cloud transmission"
            >
              <Sparkles className="w-3.5 h-3.5 text-vault-violetLight" />
              <span>Suggest Title (Local)</span>
            </button>

            <button
              type="button"
              disabled={!content.trim() || isProcessingAI}
              onClick={handleExtractTags}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-300 hover:text-white border border-midnight-700 disabled:opacity-40 transition-colors"
              title="Extract taxonomy tags on-device"
            >
              <Tag className="w-3.5 h-3.5 text-vault-electricLight" />
              <span>Extract Tags (Local)</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={!content.trim()}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-vault-violet to-vault-electric hover:opacity-90 active:scale-95 text-white shadow-md shadow-vault-violet/20 disabled:opacity-40 transition-all"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Memory</span>
            <CornerDownLeft className="w-3 h-3 text-slate-300 ml-1" />
          </button>
        </div>
      </form>
    </div>
  );
};
