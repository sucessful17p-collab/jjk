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
import { searchIndex } from '../../search/indexer';
import { HybridRouter } from '../../ai/hybridRouter';
import type { Memory } from '../../types';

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
      const memory = await memoryRepo.createMemory(finalTitle, content.trim(), tags);
      searchIndex.indexMemory(memory);
      onMemoryCreated(memory);

      setTitle('');
      setContent('');
      setTags([]);
      setSaveSuccessMsg('Saved. You can return to this thought whenever you need it.');
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err: any) {
      console.error('Failed to save memory', err);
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
        setAiMessage(`Suggested title via ${res.modelIdentifier} (${res.durationMs}ms)`);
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
        setAiMessage(`Extracted ${res.data.tags.length} tags on-device (${res.durationMs}ms)`);
      }
    } catch (err) {
      setAiMessage('Local tag extraction failed.');
    } finally {
      setIsProcessingAI(false);
      setTimeout(() => setAiMessage(null), 3500);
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
          <div className="p-2 rounded-xl bg-vault-violet/10 border border-vault-violet/30 text-vault-violetLight text-xs flex items-center space-x-2 font-mono">
            <Sparkles className="w-3.5 h-3.5 shrink-0 animate-spin" />
            <span>{aiMessage}</span>
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-midnight-800/80">
          <div className="flex items-center space-x-2">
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
