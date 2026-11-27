import React, { useState, useEffect, useRef } from 'react';
import {
  Network,
  ArrowRight,
  AlertTriangle,
  Link2,
  Plus,
  Clock,
  Sparkles,
  CheckCircle2,
  Trash2,
  GitGraph,
  List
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
  const [viewMode, setViewMode] = useState<'timeline' | 'graph'>('timeline');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (selectedMemoryId) {
      loadTrail(selectedMemoryId);
    }
  }, [selectedMemoryId]);

  const loadTrail = async (memId: string) => {
    const nodes = await TrailBuilder.buildTrail(memId);
    setTrail(nodes);
  };

  // Draw Interactive Graph on Canvas
  useEffect(() => {
    if (viewMode !== 'graph' || !canvasRef.current || trail.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const palette = getComputedStyle(document.documentElement);
    const violet = palette.getPropertyValue('--mindvault-violet').trim() || '#7659D9';
    const violetLight = palette.getPropertyValue('--mindvault-violet-light').trim() || '#BBAAFF';
    const blue = palette.getPropertyValue('--mindvault-blue').trim() || '#286BCC';
    const rose = palette.getPropertyValue('--mindvault-rose').trim() || '#F0788E';
    const slate = palette.getPropertyValue('--mindvault-slate').trim() || '#A5B4C8';
    ctx.clearRect(0, 0, width, height);

    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * 0.35;

    // Node layout positions
    const nodePositions = new Map<string, { x: number; y: number; node: TrailNode }>();
    const otherNodes = trail.filter(n => !n.isOrigin);

    // Place origin node at center
    const originNode = trail.find(n => n.isOrigin) || trail[0];
    nodePositions.set(originNode.memory.id, { x: centerX, y: centerY, node: originNode });

    // Place connected nodes around the perimeter
    const totalOthers = otherNodes.length;
    otherNodes.forEach((n, idx) => {
      const angle = (idx / totalOthers) * 2 * Math.PI - Math.PI / 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      nodePositions.set(n.memory.id, { x, y, node: n });
    });

    // Draw Edges
    trail.forEach(target => {
      if (target.isOrigin) return;
      const p1 = nodePositions.get(originNode.memory.id);
      const p2 = nodePositions.get(target.memory.id);
      if (!p1 || !p2) return;

      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);

      if (target.isConflict) {
        ctx.strokeStyle = rose;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
      } else if (target.relationship?.type === 'DERIVED_FROM') {
        ctx.strokeStyle = violetLight;
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = blue;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Edge Label at midpoint
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillStyle = target.isConflict ? rose : slate;
      ctx.textAlign = 'center';
      ctx.fillText(target.relationship?.type || 'CONNECTED', midX, midY - 6);
    });

    // Draw Nodes
    nodePositions.forEach((pos, memId) => {
      const isOrigin = pos.node.isOrigin;
      const isConflict = pos.node.isConflict;
      const nodeRadius = isOrigin ? 24 : 18;

      // Glow ring
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nodeRadius + 4, 0, 2 * Math.PI);
      ctx.fillStyle = isOrigin
        ? 'rgba(118, 89, 217, 0.25)'
        : isConflict
        ? 'rgba(240, 120, 142, 0.25)'
        : 'rgba(40, 107, 204, 0.15)';
      ctx.fill();

      // Node Body
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, nodeRadius, 0, 2 * Math.PI);
      ctx.fillStyle = isOrigin ? violet : isConflict ? rose : '#1B2940';
      ctx.strokeStyle = isOrigin ? violetLight : isConflict ? '#FFC0CC' : '#536B92';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      // Label below node
      ctx.font = isOrigin ? 'bold 11px Inter, sans-serif' : '10px Inter, sans-serif';
      ctx.fillStyle = '#F5F7FC';
      ctx.textAlign = 'center';
      const label = pos.node.memory.title.length > 20
        ? pos.node.memory.title.slice(0, 18) + '...'
        : pos.node.memory.title;
      ctx.fillText(label, pos.x, pos.y + nodeRadius + 14);
    });

  }, [viewMode, trail]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * 0.35;
    const otherNodes = trail.filter(n => !n.isOrigin);
    const totalOthers = otherNodes.length;

    // Check click on outer nodes to refocus
    otherNodes.forEach((n, idx) => {
      const angle = (idx / totalOthers) * 2 * Math.PI - Math.PI / 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      const dist = Math.hypot(clickX - x, clickY - y);
      if (dist <= 25) {
        setSelectedMemoryId(n.memory.id);
      }
    });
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

  return (
    <div className="space-y-5">
      {/* Focal Thought Selector */}
      <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center space-x-2">
            <Network className="w-4 h-4 text-vault-violetLight" />
            <h3 className="text-sm font-semibold text-white">Source-Linked Idea Trails</h3>
          </div>

          <div className="flex items-center space-x-2">
            {/* View Mode Switcher */}
            <div className="flex items-center p-0.5 rounded-lg bg-midnight-950 border border-midnight-800 text-xs">
              <button
                onClick={() => setViewMode('timeline')}
                className={`px-2.5 py-1 rounded-md flex items-center space-x-1 font-mono transition-colors ${
                  viewMode === 'timeline'
                    ? 'bg-vault-violet text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Timeline</span>
              </button>
              <button
                onClick={() => setViewMode('graph')}
                className={`px-2.5 py-1 rounded-md flex items-center space-x-1 font-mono transition-colors ${
                  viewMode === 'graph'
                    ? 'bg-vault-violet text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <GitGraph className="w-3.5 h-3.5" />
                <span>Interactive Graph</span>
              </button>
            </div>

            <button
              onClick={() => setIsAddingRel(!isAddingRel)}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-midnight-800 hover:bg-midnight-700 text-slate-200 border border-midnight-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-vault-violetLight" />
              <span>Connect Thoughts</span>
            </button>
          </div>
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

      {/* Render Graph Mode or Timeline Mode */}
      {viewMode === 'graph' ? (
        <div className="bg-midnight-900 border border-midnight-800 rounded-2xl p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-slate-400 uppercase tracking-wider">
              Local Subgraph Visualization ({trail.length} nodes)
            </span>
            <span className="text-slate-500 font-mono text-[11px]">
              Click outer node to re-center focal origin
            </span>
          </div>

          <div className="relative flex justify-center bg-midnight-950 rounded-xl border border-midnight-800 p-2">
            <canvas
              ref={canvasRef}
              width={640}
              height={400}
              onClick={handleCanvasClick}
              className="max-w-full cursor-pointer rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-slate-400 pt-1">
            <div className="flex items-center space-x-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-vault-violet" />
              <span>Focal Memory</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-vault-electric" />
              <span>RELATED_TO</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-vault-violetLight" />
              <span>DERIVED_FROM</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-vault-rose" />
              <span>CONTRADICTS (Conflict Edge)</span>
            </div>
          </div>
        </div>
      ) : (
        /* Chronological Trail Flow */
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
      )}
    </div>
  );
};
