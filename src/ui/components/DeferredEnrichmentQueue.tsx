import React, { useEffect, useState } from 'react';
import { Cloud, WifiOff } from 'lucide-react';
import { db } from '../../db/database';
import type { Memory } from '../../types';

export const DeferredEnrichmentQueue: React.FC<{ memories: Memory[]; isOnline: boolean; onReview: (memory: Memory) => void }> = ({ memories, isOnline, onReview }) => {
  const [queuedIds, setQueuedIds] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    void db.deferredEnrichment.toArray().then(items => {
      if (!alive) return;
      setQueuedIds(items.map(item => item.memoryId));
      if (isOnline) void db.deferredEnrichment.toCollection().modify({ state: 'READY_FOR_REVIEW' });
    });
    return () => { alive = false; };
  }, [memories, isOnline]);
  const queued = memories.filter(memory => queuedIds.includes(memory.id) && !memory.isArchived);
  if (!queued.length) return null;
  return <section className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4" aria-label="Deferred enrichment queue">
    <div className="mb-2 flex items-center gap-2 text-amber-200"><Cloud className="h-4 w-4"/><h3 className="text-sm font-semibold">Long study notes · deferred review</h3></div>
    <p className="text-xs text-slate-400">These notes remain encrypted locally. {isOnline ? 'Connection is back. Review selected excerpts in Context Capsule; nothing is uploaded until you approve and run cloud synthesis.' : 'When you are online, you can review a note and explicitly approve selected excerpts in Context Capsule.'}</p>
    <ul className="mt-3 space-y-2">{queued.map(memory => <li key={memory.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-midnight-950/70 px-3 py-2"><span className="truncate text-xs text-slate-200">{memory.title}</span><button type="button" onClick={() => onReview(memory)} className="inline-flex items-center gap-1 rounded-lg border border-amber-300/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-300/10">{isOnline ? <Cloud className="h-3 w-3"/> : <WifiOff className="h-3 w-3"/>}Review in Capsule</button></li>)}</ul>
  </section>;
};
