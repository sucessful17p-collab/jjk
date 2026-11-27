import type { Memory } from '../types';

/**
 * Picks one saved, non-archived thought for a local-calendar-day spotlight.
 * The same vault and local date always produce the same pick, with no stored
 * engagement profile or background notification.
 */
export function getDailyMemory(memories: Memory[], date = new Date()): Memory | null {
  const eligible = memories
    .filter(memory => !memory.isArchived && Boolean(memory.title.trim() || memory.content.trim()))
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

  if (eligible.length === 0) return null;

  const localDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  const index = ((localDay % eligible.length) + eligible.length) % eligible.length;
  return eligible[index];
}
