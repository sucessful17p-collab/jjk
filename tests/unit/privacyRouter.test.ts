import { describe, expect, it } from 'vitest';
import { classifyPrivacyRoute, redactIdentifiersLocally } from '../../src/ai/privacyRouter';

describe('privacy-aware route classification', () => {
  it('routes journal and health-like content as sensitive', () => {
    expect(classifyPrivacyRoute({ content: 'My journal about anxiety this week' }, 'SUMMARIZE_NOTE').sensitive).toBe(true);
  });

  it('recognizes credential-shaped tokens', () => {
    const syntheticJwt = `eyJ${'a'.repeat(20)}.${'b'.repeat(12)}.${'c'.repeat(12)}`;
    expect(classifyPrivacyRoute(syntheticJwt, 'ANSWER_QUESTION').sensitive).toBe(true);
  });

  it('flags long inputs for reviewed cloud enrichment without labeling them sensitive', () => {
    const result = classifyPrivacyRoute({ content: 'x'.repeat(101) }, 'SUMMARIZE_NOTE', 100);
    expect(result.heavy).toBe(true);
    expect(result.sensitive).toBe(false);
    expect(result.reason).toContain('reviewed capsule');
  });

  it('redacts direct identifiers before a capsule can be approved', () => {
    const redacted = redactIdentifiersLocally('Contact alex@example.com or +1 415 555 1212');
    expect(redacted.count).toBe(2);
    expect(redacted.text).not.toContain('alex@example.com');
    expect(redacted.text).not.toContain('415 555 1212');
  });
});
