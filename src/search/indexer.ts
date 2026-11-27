import type { Memory } from '../types';

export interface SearchResult {
  memory: Memory;
  score: number;
  matchedTerms: string[];
  excerpt: string;
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
  'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
  'to', 'was', 'were', 'will', 'with', 'this', 'then', 'they'
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

export class InMemorySearchIndex {
  // Term -> Map of MemoryId -> Frequency
  private index: Map<string, Map<string, number>> = new Map();
  // MemoryId -> Memory object reference
  private documents: Map<string, Memory> = new Map();

  /**
   * Clears the entire index from memory.
   */
  public clear(): void {
    this.index.clear();
    this.documents.clear();
  }

  /**
   * Rebuilds index from a collection of decrypted memories.
   */
  public rebuild(memories: Memory[]): void {
    this.clear();
    for (const mem of memories) {
      this.indexMemory(mem);
    }
  }

  public indexMemory(memory: Memory): void {
    this.documents.set(memory.id, memory);
    const fullText = `${memory.title} ${memory.content} ${memory.tags.join(' ')}`;
    const tokens = tokenize(fullText);

    // Compute term frequencies
    const freqMap = new Map<string, number>();
    for (const token of tokens) {
      freqMap.set(token, (freqMap.get(token) || 0) + 1);
    }

    for (const [token, count] of freqMap.entries()) {
      let postings = this.index.get(token);
      if (!postings) {
        postings = new Map<string, number>();
        this.index.set(token, postings);
      }
      postings.set(memory.id, count);
    }
  }

  public removeMemory(memoryId: string): void {
    this.documents.delete(memoryId);
    for (const [, postings] of this.index.entries()) {
      postings.delete(memoryId);
    }
  }

  /**
   * Searches the indexed memories and ranks by BM25-style frequency score.
   */
  public search(query: string, limit: number = 10): SearchResult[] {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) {
      // Return newest memories if query is empty or stop-words
      return Array.from(this.documents.values())
        .filter(m => !m.isArchived)
        .slice(0, limit)
        .map(memory => ({
          memory,
          score: 1.0,
          matchedTerms: [],
          excerpt: memory.content.slice(0, 150) + (memory.content.length > 150 ? '...' : '')
        }));
    }

    const scores = new Map<string, { score: number; matchedTerms: Set<string> }>();

    for (const token of queryTokens) {
      const postings = this.index.get(token);
      if (!postings) continue;

      const docCount = postings.size;
      const totalDocs = this.documents.size || 1;
      const idf = Math.log(1 + (totalDocs - docCount + 0.5) / (docCount + 0.5));

      for (const [memId, tf] of postings.entries()) {
        const mem = this.documents.get(memId);
        if (!mem || mem.isArchived) continue;

        let entry = scores.get(memId);
        if (!entry) {
          entry = { score: 0, matchedTerms: new Set() };
          scores.set(memId, entry);
        }

        // Title boost
        const titleTokens = tokenize(mem.title);
        const titleBoost = titleTokens.includes(token) ? 2.5 : 1.0;

        entry.score += idf * ((tf * 2.2) / (tf + 1.2)) * titleBoost;
        entry.matchedTerms.add(token);
      }
    }

    const results: SearchResult[] = [];
    for (const [memId, { score, matchedTerms }] of scores.entries()) {
      const memory = this.documents.get(memId)!;
      results.push({
        memory,
        score,
        matchedTerms: Array.from(matchedTerms),
        excerpt: this.createSnippet(memory.content, Array.from(matchedTerms))
      });
    }

    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  private createSnippet(content: string, terms: string[]): string {
    if (terms.length === 0 || content.length <= 160) {
      return content.slice(0, 160);
    }

    const lower = content.toLowerCase();
    let bestIndex = -1;
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
        bestIndex = idx;
      }
    }

    if (bestIndex === -1) {
      return content.slice(0, 160) + '...';
    }

    const start = Math.max(0, bestIndex - 40);
    const end = Math.min(content.length, start + 160);
    let snippet = content.slice(start, end);
    if (start > 0) snippet = '...' + snippet;
    if (end < content.length) snippet = snippet + '...';
    return snippet;
  }
}

export const searchIndex = new InMemorySearchIndex();
