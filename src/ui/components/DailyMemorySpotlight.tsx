import React from 'react';
import { ArrowUpRight, CalendarDays, Sparkles } from 'lucide-react';
import { getDailyMemory } from '../../gems/dailyMemory';
import type { Memory } from '../../types';

interface DailyMemorySpotlightProps {
  memories: Memory[];
  onExplore: (memory: Memory) => void;
}

export const DailyMemorySpotlight: React.FC<DailyMemorySpotlightProps> = ({ memories, onExplore }) => {
  const memory = getDailyMemory(memories);
  if (!memory) return null;

  const excerpt = memory.content.trim();
  const dateLabel = new Date(memory.createdAt).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  });

  return (
    <section className="daily-spotlight relative isolate overflow-hidden rounded-2xl border border-vault-violet/25 bg-gradient-to-br from-vault-violet/10 via-midnight-900 to-midnight-900 p-5 shadow-xl" aria-labelledby="daily-spotlight-title">
      <div className="daily-spotlight-glow pointer-events-none absolute -right-10 -top-16 -z-10 h-48 w-48 rounded-full bg-vault-violet/15 blur-3xl" aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-2 text-vault-violetLight">
            <span className="daily-spotlight-icon flex h-8 w-8 items-center justify-center rounded-xl border border-vault-violet/20 bg-vault-violet/10">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em]">A thought to reconnect with</p>
              <h3 id="daily-spotlight-title" className="text-sm font-semibold text-white">Today in your vault</h3>
            </div>
          </div>

          <div className="pl-10">
            <p className="text-sm font-medium text-slate-100">{memory.title || 'Untitled thought'}</p>
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-400 line-clamp-3">{excerpt}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500">
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" aria-hidden="true" />Saved {dateLabel}</span>
              {memory.tags.slice(0, 3).map(tag => <span key={tag} className="rounded-md bg-midnight-800 px-1.5 py-0.5 text-slate-400">#{tag}</span>)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onExplore(memory)}
          className="group inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-vault-violet/30 bg-vault-violet/10 px-3 py-2 text-xs font-medium text-vault-violetLight transition-all hover:-translate-y-0.5 hover:border-vault-violet/50 hover:bg-vault-violet/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-violet"
        >
          Trace its trail
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-4 border-t border-midnight-700/70 pt-3 pl-10 text-[10px] text-slate-500">
        Picked on this device from your unarchived memories. Nothing is sent or added to your history.
      </p>
    </section>
  );
};
