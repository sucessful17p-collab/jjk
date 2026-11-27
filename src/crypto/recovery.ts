import { sha256 } from './hashing';

// Curated dictionary of 64 distinct mnemonic words for 12-word recovery seed
const WORD_LIST = [
  'alpha', 'anchor', 'beacon', 'breeze', 'bridge', 'candle', 'canyon', 'cascade',
  'cipher', 'clarity', 'compass', 'cortex', 'crystal', 'delta', 'echo', 'ember',
  'falcon', 'flame', 'forest', 'fountain', 'galaxy', 'glacier', 'gravity', 'harbor',
  'haven', 'horizon', 'island', 'jasper', 'journey', 'lagoon', 'lantern', 'legacy',
  'matrix', 'meadow', 'meridian', 'nebula', 'nexus', 'oasis', 'ocean', 'orbit',
  'pathway', 'phoenix', 'pioneer', 'prism', 'pulsar', 'quantum', 'radiance', 'ridge',
  'river', 'sanctuary', 'satellite', 'shadow', 'solace', 'spectrum', 'summit', 'timber',
  'tundra', 'valley', 'vector', 'velocity', 'vertex', 'voyage', 'zenith', 'zephyr'
];

/**
 * Generates a 12-word recovery mnemonic phrase.
 */
export function generateRecoveryPhrase(): string {
  const entropy = crypto.getRandomValues(new Uint8Array(12));
  const words: string[] = [];
  for (let i = 0; i < 12; i++) {
    const wordIndex = entropy[i] % WORD_LIST.length;
    words.push(WORD_LIST[wordIndex]);
  }
  return words.join(' ');
}

/**
 * Verifies if a given recovery phrase matches the recorded recovery hash.
 */
export async function verifyRecoveryPhrase(
  phrase: string,
  expectedHash: string
): Promise<boolean> {
  const normalized = phrase.trim().toLowerCase();
  const hash = await sha256(normalized);
  return hash === expectedHash;
}
