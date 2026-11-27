import React, { useMemo, useState } from 'react';
import { BookOpenCheck, RotateCcw, Sparkles, GitCompareArrows } from 'lucide-react';
import type { Memory } from '../../types';
import { RelationshipStore } from '../../trails/relationshipStore';

/** Local-only continuity aids for exam-prep students. These are excerpts and
 * deterministic prompts from unlocked notes, not generated claims. */
export const StudyContinuity: React.FC<{ memories: Memory[]; onOpen: (memory: Memory) => void; onCompareCloud: (ids: string[]) => void }> = ({ memories, onOpen, onCompareCloud }) => {
  const [showAnswer, setShowAnswer] = useState(false);
  const [driftSaved, setDriftSaved] = useState<string[]>([]);
  const latest = useMemo(() => memories.filter(m => !m.isArchived).sort((a, b) => b.updatedAt - a.updatedAt)[0], [memories]);
  const card = useMemo(() => {
    const source = latest?.content.split(/(?<=[.!?])\s+/).find(s => s.trim().length > 35)?.trim();
    if (!source) return null;
    const words = source.split(/\s+/);
    return { prompt: `Recall this idea from “${latest!.title}” in your own words.`, answer: words.length > 24 ? `${words.slice(0, 20).join(' ')}…` : source };
  }, [latest]);

  const driftCandidates = useMemo(() => {
    const anchors = /\b(?:decided|decision|will|won't|will not|always|never|must|should|instead|no longer|stop|continue|switch)\b/i;
    const terms = (text: string) => new Set((text.toLowerCase().match(/\b[a-z]{5,}\b/g) || []).filter(word => !['about', 'their', 'there', 'would', 'could', 'should', 'which', 'because', 'thing'].includes(word)));
    const list = memories.filter(m => !m.isArchived && anchors.test(m.content)).slice(0, 60);
    const pairs: Array<{ a: Memory; b: Memory; shared: string[] }> = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const shared = [...terms(list[i].content)].filter(term => terms(list[j].content).has(term));
      const oppositeCue = (/\b(no longer|won't|will not|never|stop|instead)\b/i.test(list[i].content) !== /\b(no longer|won't|will not|never|stop|instead)\b/i.test(list[j].content));
      if (shared.length >= 2 && oppositeCue) pairs.push({ a: list[i], b: list[j], shared: shared.slice(0, 4) });
    }
    return pairs.slice(0, 3);
  }, [memories]);
  if (!latest) return null;
  return <div className="space-y-4"><section aria-label="Study continuity" className="grid gap-4 lg:grid-cols-2">
    <article className="rounded-2xl border border-vault-electric/20 bg-midnight-900 p-4 shadow-lg">
      <div className="mb-2 flex items-center gap-2 text-vault-electricLight"><RotateCcw className="h-4 w-4"/><h3 className="text-sm font-semibold">Where was I?</h3></div>
      <p className="text-xs text-slate-400">A local resume brief from your latest study note. Nothing is sent.</p>
      <h4 className="mt-3 text-sm font-medium text-white">{latest.title}</h4>
      <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-slate-300">{latest.content}</p>
      <button type="button" onClick={() => onOpen(latest)} className="mt-3 rounded-lg border border-vault-electric/30 px-3 py-1.5 text-xs text-vault-electricLight hover:bg-vault-electric/10">Resume this study trail</button>
    </article>
    <article className="rounded-2xl border border-vault-violet/20 bg-midnight-900 p-4 shadow-lg">
      <div className="mb-2 flex items-center gap-2 text-vault-violetLight"><BookOpenCheck className="h-4 w-4"/><h3 className="text-sm font-semibold">A quick recall check</h3><Sparkles className="ml-auto h-3.5 w-3.5"/></div>
      {card ? <>
        <p className="mt-3 text-sm text-white">{card.prompt}</p>
        {showAnswer && <blockquote className="mt-3 border-l-2 border-vault-violet/50 pl-3 text-xs leading-relaxed text-slate-300">{card.answer}</blockquote>}
        <button type="button" onClick={() => setShowAnswer(v => !v)} className="mt-3 rounded-lg border border-vault-violet/30 px-3 py-1.5 text-xs text-vault-violetLight hover:bg-vault-violet/10">{showAnswer ? 'Hide source excerpt' : 'Reveal source excerpt'}</button>
        <p className="mt-2 text-[10px] text-slate-500">Built on-device from your latest note; answer is a source excerpt, not an AI-generated fact.</p>
      </> : <p className="mt-3 text-xs text-slate-400">Add a longer study note to create a source-grounded recall card.</p>}
    </article>
  </section>
  {driftCandidates.length > 0 && <section className="rounded-2xl border border-amber-300/20 bg-midnight-900 p-4" aria-label="Possible decision drift">
    <div className="flex items-center gap-2 text-amber-200"><GitCompareArrows className="h-4 w-4"/><h3 className="text-sm font-semibold">Possible decision drift</h3></div>
    <p className="mt-1 text-xs text-slate-400">A quick local phrase-overlap check, not a conclusion. Review the original notes and confirm any conflict yourself.</p>
    <div className="mt-3 space-y-2">{driftCandidates.map(({ a, b, shared }) => {
      const relId = RelationshipStore.makeCanonicalId(a.id, b.id, 'CONTRADICTS').id;
      const saved = driftSaved.includes(relId);
      return <article key={relId} className="rounded-xl border border-midnight-700 bg-midnight-950/60 p-3">
        <p className="text-xs font-medium text-slate-200">{a.title} <span className="text-slate-500">↔</span> {b.title}</p>
        <p className="mt-1 text-[11px] text-slate-400">Shared terms: {shared.join(', ')}</p>
        <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={async () => { await RelationshipStore.createRelationship(a.id, b.id, 'CONTRADICTS', 'USER_CONFIRMED', `User reviewed local phrase-overlap candidate; shared terms: ${shared.join(', ')}`); setDriftSaved(ids => [...new Set([...ids, relId])]); }} disabled={saved} className="rounded-lg border border-amber-300/25 px-2.5 py-1 text-[11px] text-amber-100 disabled:opacity-50">{saved ? 'Confirmed in Idea Trails' : 'Confirm conflict'}</button><button type="button" onClick={() => onCompareCloud([a.id, b.id])} className="rounded-lg border border-vault-electric/25 px-2.5 py-1 text-[11px] text-vault-electricLight">Review both in Capsule</button></div>
      </article>;
    })}</div>
  </section>}
  </div>;
};
