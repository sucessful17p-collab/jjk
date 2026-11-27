import React, { useState, useEffect } from 'react';
import {
  Network,
  ArrowRight,
  AlertTriangle,
  Link2,
  Plus,
  Clock,
  Sparkles,
  CheckCircle2,
  Trash2
} from 'lucide-react';
import { TrailBuilder, type TrailNode } from '../../trails/trailBuilder';
import { RelationshipStore } from '../../trails/relationshipStore';
import type { Memory, RelationshipType } from '../../types';

interface IdeaTrailViewProps {
  memories: Memory[];
  initialFocusMemory?: Memory | null;
}

export const IdeaTrailView: React.FC<IdeaTrailViewProps> = ({
  memories,
  initialFocusMemory,
}) => {
  const [selectedMemoryId, setSelectedMemoryId] = useState<string>(
    initialFocusMemory ? initialFocusMemory.id : memories[0]?.id || ''
  );
  const [trail, setTrail] = useState<TrailNode[]>([]);
  const [targetConnectId, setTargetConnectId] = useState<string>('');
  const [connectType, setConnectType] = useState<RelationshipType>('RELATED_TO');
  const [rationale, setRationale] = useState<string>('');
  const [isAddingRel, setIsAddingRel] = useState(false);

  useEffect(() => {
    if (selectedMemoryId) {
      loadTrail(selectedMemoryId);
    }
  }, [selectedMemoryId]);

  const loadTrail = async (memId: string) => {
    const nodes = await TrailBuilder.buildTrail(memId);
    setTrail(nodes);
  };

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemoryId || !targetConnectId || selectedMemoryId === targetConnectId) return;

    try {
      await RelationshipStore.createRelationship(
        selectedMemoryId,
        targetConnectId,
        connectType,
        'USER_CONFIRMED',
        rationale.trim() || undefined
      );
      setTargetConnectId('');
      setRationale('');
      setIsAddingRel(false);
      await loadTrail(selectedMemoryId);
    } catch (err) {
      console.error('Failed to create relationship', err);
    }
  };

  const handleDeleteRelationship = async (relId: string) => {
    try {
      await RelationshipStore.deleteRelationship(relId);
      await loadTrail(selectedMemoryId);
    } catch (err) {
      console.error('Failed to delete relationship', err);
    }
  };

  const focusMemory = memories.find(m => m.id === selectedMemoryId);

  return (
    <div className="space-y-5">
      {/* Focal Thought Selector */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Network className="w-4 h-4 text-vault-violetLight" />
            <h3 className="text-sm font-semibold text-white">Source-Linked Idea Trails</h3>
          </div>
          <button
            onClick={() => setIsAddingRel(!isAddingRel)}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 border border-midnight-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-vault-violetLight" />
            <span>Connect Thoughts</span>
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-3">
          Trace how an idea originated, what derived from it, and what historical decisions contradict it. Unlike flat lists, Idea Trails represent the true evolution of your thinking.
        </p>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Focal Memory Origin:
          </label>
          <select
            value={selectedMemoryId}
            onChange={e => setSelectedMemoryId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-midnight-950 border border-midnight-800 text-xs text-white focus:outline-none focus:border-vault-violet"
          >
            {memories.map(m => (
              <option key={m.id} value={m.id}>
                {m.title} ({new Date(m.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>

        {/* Connect relationship form modal */}
        {isAddingRel && (
          <form onSubmit={handleCreateRelationship} className="mt-4 p-4 rounded-xl bg-midnight-950 border border-midnight-800 space-y-3">
            <h4 className="text-xs font-mono text-vault-violetLight uppercase">Add User-Confirmed Knowledge Edge</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Target Memory:</label>
                <select
                  value={targetConnectId}
                  onChange={e => setTargetConnectId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-midnight-900 border border-midnight-700 text-xs text-white"
                  required
                >
                  <option value="">Select target memory...</option>
                  {memories
                    .filter(m => m.id !== selectedMemoryId)
                    .map(m => (
                      <option key={m.id} value={m.id}>{m.title}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Relationship Type:</label>
                <select
                  value={connectType}
                  onChange={e => setConnectType(e.target.value as RelationshipType)}
                  className="w-full px-3 py-1.5 rounded-lg bg-midnight-900 border border-midnight-700 text-xs text-white"
                >
                  <option value="RELATED_TO">RELATED_TO (Symmetric)</option>
                  <option value="DERIVED_FROM">DERIVED_FROM (Directional)</option>
                  <option value="CONTRADICTS">CONTRADICTS (Conflict)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Rationale / Context (Optional):</label>
              <input
                type="text"
                value={rationale}
                onChange={e => setRationale(e.target.value)}
                placeholder="Why are these thoughts connected?"
                className="w-full px-3 py-1.5 rounded-lg bg-midnight-900 border border-midnight-700 text-xs text-white placeholder-slate-600"
              />
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setIsAddingRel(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 bg-midnight-900 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!targetConnectId}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-vault-violet hover:bg-vault-violet/90 disabled:opacity-40"
              >
                Save Relationship
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Chronological Trail Flow */}
      <div className="space-y-3">
        <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">
          Connected Trail ({trail.length} nodes)
        </h4>

        {trail.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-midnight-900/50 rounded-2xl border border-midnight-800">
            No connections found for this memory. Connect it with another thought above!
          </div>
        ) : (
          <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-midnight-800">
            {trail.map((node, idx) => {
              const isOrigin = node.isOrigin;
              const isConflict = node.isConflict;
              const rel = node.relationship;

              return (
                <div key={node.memory.id} className="relative">
                  {/* Timeline bullet icon */}
                  <div
                    className={`absolute -left-6 top-4 w-5 h-5 rounded-full flex items-center justify-center -translate-x-1/2 border ${
                      isConflict
                        ? 'bg-vault-rose/20 border-vault-rose text-vault-rose'
                        : isOrigin
                        ? 'bg-vault-violet/30 border-vault-violetLight text-vault-violetLight ring-4 ring-midnight-950'
                        : 'bg-midnight-800 border-midnight-700 text-slate-400'
                    }`}
                  >
                    {isConflict ? <AlertTriangle className="w-3 h-3" /> : <div className="w-2 h-2 rounded-full bg-current" />}
                  </div>

                  <div
                    className={`p-4 rounded-2xl border shadow-md transition-all ${
                      isConflict
                        ? 'bg-midnight-900 border-vault-rose/40'
                        : isOrigin
                        ? 'bg-midnight-900 border-vault-violet/40 ring-1 ring-vault-violet/20'
                        : 'bg-midnight-900 border-midnight-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-semibold text-white">
                          {node.memory.title}
                        </span>
                        {isOrigin && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-vault-violet/20 text-vault-violetLight border border-vault-violet/40">
                            Focal Origin
                          </span>
                        )}
                        {isConflict && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-vault-rose/20 text-vault-rose border border-vault-rose/40">
                            Conflict Edge
                          </span>
                        )}
                      </div>

                      <div className="flex items-center space-x-2 text-[11px] font-mono text-slate-500">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(node.memory.createdAt).toLocaleDateString()}</span>
                        {rel && (
                          <button
                            onClick={() => handleDeleteRelationship(rel.id)}
                            className="text-slate-600 hover:text-vault-rose p-0.5"
                            title="Remove relationship edge"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed font-sans mb-2">
                      {node.memory.content}
                    </p>

                    {rel && (
                      <div className="p-2 rounded-lg bg-midnight-950 border border-midnight-800 text-[11px] font-mono flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <Link2 className="w-3.5 h-3.5 text-vault-violetLight" />
                          <span className="text-vault-violetLight">{rel.type}</span>
                          <span className="text-slate-500">({rel.provenance})</span>
                          {rel.rationale && <span className="text-slate-400 italic">· {rel.rationale}</span>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
