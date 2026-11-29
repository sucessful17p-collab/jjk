import React, { useState } from 'react';
import {
  Search,
  Tag,
  Clock,
  History,
  Trash2,
  Archive,
  ArchiveRestore,
  Edit3,
  Check,
  X,
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { memoryRepo } from '../../db/memoryRepo';
import { searchIndex } from '../../search/indexer';
import type { Memory } from '../../types';

interface MemoryListProps {
  memories: Memory[];
  onMemoryUpdated: (mem: Memory) => void;
  onMemoryDeleted: (id: string) => void;
  onSelectForTrail?: (mem: Memory) => void;
}

export const MemoryList: React.FC<MemoryListProps> = ({
  memories,
  onMemoryUpdated,
  onMemoryDeleted,
  onSelectForTrail,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Extract all unique tags
  const allTags = Array.from(
    new Set(memories.flatMap(m => m.tags))
  ).sort();

  // Filter memories
  const filteredMemories = memories.filter(mem => {
    if (selectedTag && !mem.tags.includes(selectedTag)) return false;
    if (!searchQuery.trim()) return true;

    const q = searchQuery.toLowerCase();
    return (
      mem.title.toLowerCase().includes(q) ||
      mem.content.toLowerCase().includes(q) ||
      mem.tags.some(t => t.toLowerCase().includes(q))
    );
  });

  const handleStartEdit = (mem: Memory) => {
    setEditingId(mem.id);
    setEditTitle(mem.title);
    setEditContent(mem.content);
  };

  const handleSaveEdit = async (id: string) => {
    try {
      const updated = await memoryRepo.updateMemory(id, editTitle, editContent);
      searchIndex.indexMemory(updated);
      onMemoryUpdated(updated);
      setEditingId(null);
    } catch (err) {
      console.error('Failed to update memory', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this memory? All associated relationship edges will be safely cleaned up.')) {
      try {
        await memoryRepo.deleteMemory(id);
        searchIndex.removeMemory(id);
        onMemoryDeleted(id);
      } catch (err) {
        console.error('Failed to delete memory', err);
      }
    }
  };

  const handleToggleArchive = async (mem: Memory) => {
    try {
      const updated = await memoryRepo.setArchived(mem.id, !mem.isArchived);
      searchIndex.indexMemory(updated);
      onMemoryUpdated(updated);
    } catch (err) {
      console.error('Failed to toggle archive', err);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Tag Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search encrypted memories..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-midnight-900 border border-midnight-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Tags horizontal list */}
        {allTags.length > 0 && (
          <div className="flex items-center space-x-1 overflow-x-auto w-full sm:w-auto py-1 scrollbar-none">
            <button
              onClick={() => setSelectedTag(null)}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors ${
                selectedTag === null
                  ? 'bg-vault-violet text-white'
                  : 'bg-midnight-900 text-slate-400 hover:text-slate-200 border border-midnight-800'
              }`}
            >
              All
            </button>
            {allTags.map(tag => (
              <button
                key={tag}
                onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                className={`px-2 py-1 rounded-lg text-xs font-mono whitespace-nowrap transition-colors ${
                  selectedTag === tag
                    ? 'bg-vault-violet/20 border border-vault-violet/40 text-vault-violetLight'
                    : 'bg-midnight-900 text-slate-400 hover:text-slate-200 border border-midnight-800'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Memory Count */}
      <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
        <span>Showing {filteredMemories.length} of {memories.length} saved thoughts</span>
        {selectedTag && <span>Filtered by: #{selectedTag}</span>}
      </div>

      {/* Cards list */}
      <div className="space-y-3">
        {filteredMemories.length === 0 ? (
          <div className="text-center py-12 bg-midnight-900/40 border border-midnight-800/60 rounded-2xl p-6">
            <p className="text-sm text-slate-400">No memories found matching your criteria.</p>
            <p className="text-xs text-slate-500 mt-1">Capture your first thought above or clear filters.</p>
          </div>
        ) : (
          filteredMemories.map(mem => {
            const isEditing = editingId === mem.id;
            const hasHistory = mem.history && mem.history.length > 1;
            const isHistoryOpen = expandedHistoryId === mem.id;

            return (
              <div
                key={mem.id}
                className={`bg-midnight-900 border rounded-2xl p-4 sm:p-5 transition-all shadow-md ${
                  mem.isArchived
                    ? 'border-midnight-800/40 opacity-70'
                    : 'border-midnight-800 hover:border-midnight-700'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={e => setEditTitle(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-midnight-950 border border-midnight-700 text-sm text-white focus:outline-none focus:border-vault-violet"
                    />
                    <textarea
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                      rows={4}
                      className="w-full px-3 py-2 rounded-lg bg-midnight-950 border border-midnight-700 text-sm text-white focus:outline-none focus:border-vault-violet leading-relaxed resize-none"
                    />
                    <div className="flex justify-end space-x-2">
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white bg-midnight-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleSaveEdit(mem.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-vault-violet hover:bg-vault-violet/90 flex items-center space-x-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Version {mem.version + 1}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h4 className="text-sm font-semibold text-white tracking-tight">
                          {mem.title}
                        </h4>
                        <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-mono mt-0.5">
                          <span className="flex items-center space-x-1">
                            <Clock className="w-3 h-3" />
                            <span>{new Date(mem.createdAt).toLocaleDateString()}</span>
                          </span>
                          <span>·</span>
                          <span className="text-vault-violetLight">v{mem.version}</span>
                          {mem.isArchived && (
                            <span className="text-amber-400 bg-amber-400/10 px-1.5 py-0.2 rounded">
                              Archived
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center space-x-1 shrink-0">
                        {onSelectForTrail && (
                          <button
                            onClick={() => onSelectForTrail(mem)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-vault-violetLight hover:bg-midnight-800"
                            title="Inspect Idea Trail"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleStartEdit(mem)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-midnight-800"
                          title="Edit note (creates immutable version)"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleArchive(mem)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-midnight-800"
                          title={mem.isArchived ? 'Restore' : 'Archive'}
                        >
                          {mem.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDelete(mem.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-vault-rose hover:bg-midnight-800"
                          title="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Content */}
                    <p className="text-xs text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                      {mem.content}
                    </p>

                    <details className="mt-3 rounded-lg border border-midnight-800 bg-midnight-950/60 px-3 py-2 text-[11px] text-slate-400">
                      <summary className="cursor-pointer font-semibold text-vault-electricLight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Source & why you saved it</summary>
                      <div className="mt-2 space-y-1.5">
                        <p>Captured: {new Date(mem.capture?.capturedAt || mem.createdAt).toLocaleString()}</p>
                        <p>Source: {mem.capture?.type === 'webpage' ? mem.capture.sourceTitle : 'Saved directly in MindVault'}</p>
                        {mem.capture?.sourceUrl && <a href={mem.capture.sourceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex max-w-full items-center gap-1 break-all text-vault-electricLight underline">{mem.capture.sourceUrl}<ExternalLink className="h-3 w-3 shrink-0"/></a>}
                        <p><span className="font-semibold text-slate-300">Why saved:</span> {mem.capture?.reason || 'Saved directly by you in MindVault.'}</p>
                        <blockquote className="border-l-2 border-vault-electric/40 pl-2 text-slate-300">{mem.capture?.excerpt || mem.content.slice(0, 500)}{!mem.capture?.excerpt && mem.content.length > 500 ? '…' : ''}</blockquote>
                        {mem.capture?.excerptTruncated && <p className="text-amber-200">The source selection was longer than the saved excerpt limit.</p>}
                        {mem.capture?.localSummary && <p><span className="font-semibold text-slate-300">On-device summary:</span> {mem.capture.localSummary}</p>}
                      </div>
                    </details>

                    {/* Tags */}
                    {mem.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {mem.tags.map(t => (
                          <span
                            key={t}
                            onClick={() => setSelectedTag(t)}
                            className="cursor-pointer text-[11px] font-mono text-slate-400 hover:text-vault-violetLight bg-midnight-950 border border-midnight-800 px-2 py-0.5 rounded-md"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Version History Toggle */}
                    {hasHistory && (
                      <div className="mt-3 pt-2.5 border-t border-midnight-800/60">
                        <button
                          onClick={() => setExpandedHistoryId(isHistoryOpen ? null : mem.id)}
                          className="flex items-center space-x-1 text-[11px] text-slate-400 hover:text-slate-200 font-mono"
                        >
                          <History className="w-3 h-3 text-vault-violetLight" />
                          <span>{mem.history!.length} versions in history</span>
                          {isHistoryOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>

                        {isHistoryOpen && (
                          <div className="mt-2 space-y-2 pl-3 border-l-2 border-vault-violet/30 text-xs">
                            {mem.history!.map(h => (
                              <div key={h.version} className="bg-midnight-950 p-2.5 rounded-lg border border-midnight-800">
                                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mb-1">
                                  <span>Version {h.version}</span>
                                  <span>{new Date(h.timestamp).toLocaleString()}</span>
                                </div>
                                <div className="font-semibold text-slate-300 text-xs mb-0.5">{h.title}</div>
                                <div className="text-slate-400 text-[11px]">{h.content}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
