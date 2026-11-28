import type { TaskType } from './taskRegistry';

export type PrivacyRoute = {
  sensitive: boolean;
  heavy: boolean;
  reason: string;
};

// Conservative local-only guard. It is intentionally a routing safeguard, not a
// claim that arbitrary sensitive text can be detected perfectly.
const SENSITIVE_PATTERNS = [
  /\b(password|passphrase|secret key|api[_ -]?key|private key|recovery phrase|seed phrase|access token|refresh token|bearer)\b/i,
  /\b(?:sk|pk|AIza|gh[pousr]|xox[baprs])-?[A-Za-z0-9_-]{16,}\b|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /\b(ssn|social security|passport number|driver'?s license|credit card|cvv|bank account|routing number)\b/i,
  /\b(health|medical|diagnos(?:is|ed)|medication|therapy|therapist|mental health|journal|depression|anxiety|symptom)\b/i,
];

export function redactIdentifiersLocally(text: string): { text: string; count: number } {
  let count = 0;
  const replace = (value: string) => { if (!value) return value; count++; return '[private detail redacted on this device]'; };
  const redacted = text
    .replace(/\b(?:password|passphrase|api[_ -]?key|secret key|access token|refresh token|bearer)\s*[:=]\s*[^\s,;]+/gi, replace)
    .replace(/\b(?:sk|pk|AIza|gh[pousr]|xox[baprs])-?[A-Za-z0-9_-]{16,}\b|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, replace)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replace)
    .replace(/\b(?:\+?\d[\d ().-]{8,}\d)\b/g, replace);
  return { text: redacted, count };
}

export function classifyPrivacyRoute(input: unknown, taskType: TaskType, onDeviceMaxChars = 8000): PrivacyRoute {
  const text = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  const sensitive = SENSITIVE_PATTERNS.some(pattern => pattern.test(text));
  const heavy = text.length > onDeviceMaxChars || taskType === 'SYNTHESIZE_MEMORIES';
  return {
    sensitive,
    heavy,
    reason: sensitive
      ? 'Sensitive-content safeguard: this request is restricted to on-device processing.'
      : heavy
        ? `Long or multi-memory task (${text.length.toLocaleString()} characters; local threshold ${onDeviceMaxChars.toLocaleString()}); cloud requires a reviewed capsule.`
        : 'Short, non-sensitive task; handled locally to keep your study notes private.',
  };
}

export function hasSensitiveIndicators(input: unknown): boolean {
  const text = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  return SENSITIVE_PATTERNS.some(pattern => pattern.test(text));
}
