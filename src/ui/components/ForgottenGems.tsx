import React, { useState } from 'react';
import {
  History,
  Sparkles,
  Check,
  EyeOff,
  Clock,
  Compass,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { GemsEngine, type GemCandidate } from '../../gems/gemsEngine';
import type { Memory } from '../../types';

interface ForgottenGemsProps {
  memories: Memory[];
  onOpenMemory?: (mem: Memory) => void;
}

export const ForgottenGems: React.FC<ForgottenGemsProps> = ({
  memories,
  onOpenMemory,
}) => {
  const [selectedFocusId, setSelectedFocusId] = useState<string>(memories[0]?.id || '');
  const [candidates, setCandidates] = useState<GemCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleDiscover = async () => {
    const focusMemory = memories.find(m => m.id === selectedFocusId);
    if (!focusMemory) return;

    setIsSearching(true);
    try {
      const results = await GemsEngine.findForgottenGems(focusMemory, memories);
      setCandidates(results);
      setHasSearched(true);
    } catch (err) {
      console.error('Failed to discover forgotten gems', err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleFeedback = async (
    gemId: string,
    action: 'DISMISSED' | 'SNOOZED' | 'ACCEPTED'
  ) => {
    try {
      await GemsEngine.recordFeedback(gemId, selectedFocusId, action);
      setCandidates(candidates.filter(c => c.memory.id !== gemId));
    } catch (err) {
      console.error('Failed to record feedback', err);
    }
  };

  const focusMemory = memories.find(m => m.id === selectedFocusId);

  return (
    <div className="space-y-5">
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center space-x-2 mb-2">
          <History className="w-4 h-4 text-vault-violetLight" />
          <h3 className="text-sm font-semibold text-white">Contextual Rediscovery (Forgotten Gems)</h3>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          No noisy background notifications. When working on a thought or project, manually ask MINDVAULT:
          <em className="text-slate-300"> "Find older ideas that could be relevant here."</em>
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Select Active Working Context / Thought:
            </label>
            <select
              value={selectedFocusId}
              onChange={e => {
                setSelectedFocusId(e.target.value);
                setHasSearched(false);
                setCandidates([]);
              }}
              className="w-full px-3.5 py-2 rounded-xl bg-midnight-950 border border-midnight-800 text-xs text-white focus:outline-none focus:border-vault-violet"
            >
              {memories.map(m => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleDiscover}
            disabled={!selectedFocusId || isSearching}
            className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-vault-violet hover:bg-vault-violet/90 active:scale-95 disabled:opacity-40 transition-all shadow-md shadow-vault-violet/20 flex items-center space-x-1.5"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{isSearching ? 'Analyzing Knowledge Overlaps...' : 'Find Older Ideas Relevant Here'}</span>
          </button>
        </div>
      </div>

      {/* Discovered Candidates */}
      {hasSearched && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Discovered Past Insights ({candidates.length})
            </h4>
            <span className="text-[11px] text-slate-500">Ranked using transparent explainable signals</span>
          </div>

          {candidates.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-midnight-900/50 rounded-2xl border border-midnight-800">
              No older forgotten memories have high relevance overlap with this thought.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {candidates.map(candidate => (
                <div
                  key={candidate.memory.id}
                  className="p-4 rounded-2xl bg-midnight-900 border border-midnight-800 hover:border-vault-violet/40 transition-all flex flex-col justify-between shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-xs font-semibold text-white">
                        {candidate.memory.title}
                      </h5>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-vault-violet/15 text-vault-violetLight shrink-0">
                        Score: {candidate.score}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 line-clamp-3 font-sans leading-relaxed">
                      {candidate.memory.content}
                    </p>

                    {/* Transparent Explanation Tag */}
                    <div className="p-2 rounded-lg bg-midnight-950 border border-midnight-800 text-[10px] font-mono text-slate-400">
                      💡 Why suggested: <span className="text-slate-300">{candidate.explanation}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-midnight-800/80 text-xs">
                    <button
                      onClick={() => onOpenMemory?.(candidate.memory)}
                      className="text-vault-violetLight hover:text-white flex items-center space-x-1 font-mono text-[11px]"
                    >
                      <span>Open Original</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => handleFeedback(candidate.memory.id, 'ACCEPTED')}
                        className="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] flex items-center space-x-1"
                        title="Use this idea in current context"
                      >
                        <Check className="w-3 h-3" />
                        <span>Use This</span>
                      </button>

                      <button
                        onClick={() => handleFeedback(candidate.memory.id, 'SNOOZED')}
                        className="p-1 rounded-lg bg-midnight-800 hover:bg-midnight-700 text-slate-400 hover:text-slate-200"
                        title="Snooze for 7 days"
                      >
                        <Clock className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleFeedback(candidate.memory.id, 'DISMISSED')}
                        className="p-1 rounded-lg bg-midnight-800 hover:bg-midnight-700 text-slate-400 hover:text-vault-rose"
                        title="Dismiss recommendation"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
