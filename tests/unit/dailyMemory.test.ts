import { describe, expect, it } from 'vitest';
import { getDailyMemory } from '../../src/gems/dailyMemory';
import type { Memory } from '../../src/types';

const memory = (id: string, createdAt: number, isArchived = false): Memory => ({
  id,
  title: `Thought ${id}`,
  content: `Content for ${id}`,
  tags: [],
  createdAt,
  updatedAt: createdAt,
  isArchived,
  version: 1,
});

describe('daily memory spotlight selection', () => {
  it('returns no result when there are no eligible memories', () => {
    expect(getDailyMemory([])).toBeNull();
    expect(getDailyMemory([memory('archived', 1, true)])).toBeNull();
  });

  it('is stable for the same local day and independent of input order', () => {
    const memories = [memory('c', 30), memory('a', 10), memory('b', 20)];
    const date = new Date(2026, 10, 27, 14, 30);
    expect(getDailyMemory(memories, date)?.id).toBe(getDailyMemory([...memories].reverse(), date)?.id);
  });

  it('rotates across eligible memories over successive days', () => {
    const memories = [memory('a', 10), memory('b', 20), memory('c', 30)];
    const first = getDailyMemory(memories, new Date(2026, 10, 27))?.id;
    const second = getDailyMemory(memories, new Date(2026, 10, 28))?.id;
    expect(second).not.toBe(first);
  });

  it('never selects archived memories', () => {
    const selected = getDailyMemory([memory('a', 10, true), memory('b', 20)], new Date(2026, 10, 27));
    expect(selected?.id).toBe('b');
  });
});
