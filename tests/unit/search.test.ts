import { describe, it, expect, beforeEach } from 'vitest';
import { InMemorySearchIndex, tokenize } from '../../src/search/indexer';
import type { Memory } from '../../src/types';

describe('In-Memory Full-Text Search Subsystem', () => {
  let index: InMemorySearchIndex;

  const mockMemories: Memory[] = [
    {
      id: 'mem_1',
      title: 'Zero-Knowledge Privacy Mandate',
      content: 'All student study notes and flashcards must remain strictly encrypted on device.',
      tags: ['privacy', 'crypto'],
      createdAt: 1000,
      updatedAt: 1000,
      isArchived: false,
      version: 1,
    },
    {
      id: 'mem_2',
      title: 'Prompt API Gemini Nano',
      content: 'Chrome Prompt API delivers 85ms tokenization and sub-second key-point extraction directly on device.',
      tags: ['gemini', 'local-ai'],
      createdAt: 2000,
      updatedAt: 2000,
      isArchived: false,
      version: 1,
    },
    {
      id: 'mem_3',
      title: 'Archived Note on Old Cloud Architecture',
      content: 'Early proposal for remote server database storage.',
      tags: ['cloud'],
      createdAt: 500,
      updatedAt: 500,
      isArchived: true,
      version: 1,
    }
  ];

  beforeEach(() => {
    index = new InMemorySearchIndex();
    index.rebuild(mockMemories);
  });

  it('tokenizes text correctly removing stop-words and punctuation', () => {
    const tokens = tokenize('The quick brown fox jumps over the lazy dog!');
    expect(tokens).toContain('quick');
    expect(tokens).toContain('brown');
    expect(tokens).not.toContain('the');
  });

  it('retrieves relevant memories by exact and partial keywords', () => {
    const results = index.search('privacy encrypted');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].memory.id).toBe('mem_1');
    expect(results[0].matchedTerms).toContain('privacy');
  });

  it('boosts title matches higher than body-only matches', () => {
    const results = index.search('Prompt API');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].memory.id).toBe('mem_2');
  });

  it('filters out archived memories from active search results', () => {
    const results = index.search('Archived Note');
    const ids = results.map(r => r.memory.id);
    expect(ids).not.toContain('mem_3');
  });

  it('clears index cleanly from memory upon lock', () => {
    index.clear();
    const results = index.search('privacy');
    expect(results.length).toBe(0);
  });
});
