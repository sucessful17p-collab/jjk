import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  BookOpen,
  FileCheck2,
  Sparkles,
  Network,
  History,
  Shield,
  Cpu,
  Lock,
  ArrowRight,
  CornerDownLeft,
  X
} from 'lucide-react';
import { searchIndex } from '../../search/indexer';
import type { Memory } from '../../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  setActiveTab: (tab: string) => void;
  onOpenPreflight: () => void;
  onLockVault: () => void;
  memories: Memory[];
  onSelectMemory: (mem: Memory) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  setActiveTab,
  onOpenPreflight,
  onLockVault,
  memories,
  onSelectMemory,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Static action commands
  const navigationCommands = [
    { id: 'nav_capture', title: 'Capture New Thought', subtitle: 'Open Smart Capture input', tab: 'capture', icon: BookOpen },
    { id: 'nav_receipts', title: 'Verifiable Memory Recall', subtitle: 'Search with exact quote hashes', tab: 'receipts', icon: FileCheck2 },
    { id: 'nav_capsule', title: 'Private Context Capsule', subtitle: 'Review excerpts & cloud reasoning', tab: 'capsule', icon: Sparkles },
    { id: 'nav_trails', title: 'Idea Trails & Knowledge Graph', subtitle: 'Trace thought origin & conflicts', tab: 'trails', icon: Network },
    { id: 'nav_gems', title: 'Contextual Rediscovery (Gems)', subtitle: 'Find older related thoughts', tab: 'gems', icon: History },
    { id: 'nav_privacy', title: 'Privacy Center & Audit History', subtitle: 'Inspect encryption & log', tab: 'privacy', icon: Shield },
    { id: 'act_preflight', title: 'Check Runtime Readiness', subtitle: 'Probe browser model and Firebase AI Logic provenance', action: onOpenPreflight, icon: Cpu },
    { id: 'act_lock', title: 'Lock Memory Vault', subtitle: 'Wipe volatile keys immediately', action: onLockVault, icon: Lock },
  ];

  // Filter commands and memories based on query
  const matchingCommands = query.trim()
    ? navigationCommands.filter(c =>
        c.title.toLowerCase().includes(query.toLowerCase()) ||
        c.subtitle.toLowerCase().includes(query.toLowerCase())
      )
    : navigationCommands;

  const searchResults = query.trim()
    ? searchIndex.search(query.trim(), 5)
    : [];

  const totalItems = matchingCommands.length + searchResults.length;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % (totalItems || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + totalItems) % (totalItems || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleExecuteSelection();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  const handleExecuteSelection = () => {
    if (selectedIndex < matchingCommands.length) {
      const cmd = matchingCommands[selectedIndex];
      if (cmd.action) {
        cmd.action();
      } else if (cmd.tab) {
        setActiveTab(cmd.tab);
      }
    } else {
      const memIndex = selectedIndex - matchingCommands.length;
      const mem = searchResults[memIndex]?.memory;
      if (mem) {
        onSelectMemory(mem);
      }
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-20 p-4">
      <div className="bg-midnight-900 border border-midnight-700 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Search input */}
        <div className="p-3.5 border-b border-midnight-800 flex items-center space-x-3 bg-midnight-950">
          <Search className="w-4 h-4 text-slate-500 shrink-0 ml-1" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search memories... (Press Esc to exit)"
            className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none font-sans"
          />
          <span className="text-[10px] font-mono text-slate-500 bg-midnight-900 px-1.5 py-0.5 rounded border border-midnight-800 shrink-0">
            ESC
          </span>
        </div>

        {/* Results list */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {/* Navigation and System Commands */}
          {matchingCommands.length > 0 && (
            <div className="space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Quick Navigation & Actions
              </div>
              {matchingCommands.map((cmd, idx) => {
                const Icon = cmd.icon;
                const isSelected = selectedIndex === idx;
                return (
                  <div
                    key={cmd.id}
                    onClick={() => {
                      if (cmd.action) cmd.action();
                      else if (cmd.tab) setActiveTab(cmd.tab);
                      onClose();
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer text-xs transition-colors ${
                      isSelected
                        ? 'bg-vault-violet/20 text-white border border-vault-violet/40'
                        : 'text-slate-300 hover:bg-midnight-950'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className={`p-1.5 rounded-lg ${isSelected ? 'bg-vault-violet text-white' : 'bg-midnight-950 text-slate-400'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-semibold">{cmd.title}</div>
                        <div className="text-[11px] text-slate-500">{cmd.subtitle}</div>
                      </div>
                    </div>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-vault-violetLight" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* Searched Memories */}
          {searchResults.length > 0 && (
            <div className="space-y-0.5 pt-2 border-t border-midnight-800/80">
              <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Matched Memories ({searchResults.length})
              </div>
              {searchResults.map((res, idx) => {
                const itemIndex = matchingCommands.length + idx;
                const isSelected = selectedIndex === itemIndex;
                return (
                  <div
                    key={res.memory.id}
                    onClick={() => {
                      onSelectMemory(res.memory);
                      onClose();
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer text-xs transition-colors ${
                      isSelected
                        ? 'bg-vault-violet/20 text-white border border-vault-violet/40'
                        : 'text-slate-300 hover:bg-midnight-950'
                    }`}
                  >
                    <div className="space-y-0.5 pr-2">
                      <div className="font-semibold text-white flex items-center space-x-2">
                        <span>{res.memory.title}</span>
                        <span className="text-[10px] font-mono text-vault-violetLight">v{res.memory.version}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1">{res.excerpt}</p>
                    </div>
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-vault-violetLight shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}

          {totalItems === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">
              No matching commands or memories found for "{query}".
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="p-2.5 bg-midnight-950 border-t border-midnight-800 text-[10px] font-mono text-slate-500 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span>MINDVAULT Command Palette</span>
        </div>
      </div>
    </div>
  );
};
