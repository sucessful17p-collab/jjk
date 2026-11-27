import type { InferenceSource } from '../types';

export interface LocalExecutionResult {
  output: string;
  source: InferenceSource;
  modelIdentifier: string;
  durationMs: number;
}

export class LocalInferenceProvider {
  /**
   * Executes prompt strictly on-device.
   */
  public static async execute(
    prompt: string,
    systemInstruction?: string,
    taskType?: string
  ): Promise<LocalExecutionResult> {
    const startTime = performance.now();

    // 1. Check for native Chrome Prompt API
    // @ts-ignore
    const ai = typeof window !== 'undefined' ? (window.ai || (window as any).chrome?.ai) : undefined;
    if (ai && ai.languageModel) {
      try {
        const session = await ai.languageModel.create({
          systemPrompt: systemInstruction,
        });
        const resultText = await session.prompt(prompt);
        session.destroy?.();
        const durationMs = Math.round(performance.now() - startTime);

        return {
          output: resultText,
          source: 'SDK_REPORTED_ON_DEVICE',
          modelIdentifier: 'Gemini Nano (Chrome Prompt API)',
          durationMs,
        };
      } catch (err) {
        console.warn('Native Prompt API execution error, checking offline processor', err);
      }
    }

    // 2. Strict deterministic on-device local fallback (for non-Prompt-API Chrome profiles or tests)
    // Runs entirely client-side with zero network egress.
    const result = this.localRuleBasedProcessor(prompt, taskType);
    const durationMs = Math.round(performance.now() - startTime);

    return {
      output: result,
      source: 'STRICT_ROUTE_SUCCESS',
      modelIdentifier: 'On-Device Rule Processor (Offline)',
      durationMs,
    };
  }

  private static localRuleBasedProcessor(prompt: string, taskType?: string): string {
    const cleanContent = prompt.replace(/[{}"]/g, ' ').replace(/content:/g, ' ').trim();

    if (taskType === 'SUMMARIZE_NOTE' || prompt.toLowerCase().includes('summar')) {
      const sentences = cleanContent.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 5);
      const topSentences = sentences.slice(0, 2);
      const keyPoints = sentences.slice(0, 3).map(s => `- ${s}`);
      return JSON.stringify({
        summary: topSentences.join('. ') + '.',
        keyPoints: keyPoints.length > 0 ? keyPoints : ['- Key insight captured from source note.']
      });
    }

    if (taskType === 'EXTRACT_TAGS' || prompt.toLowerCase().includes('tag')) {
      const words = cleanContent.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
      const commonWords = new Set(['this', 'that', 'with', 'from', 'have', 'were', 'which', 'their']);
      const filtered = Array.from(new Set(words.filter(w => !commonWords.has(w)))).slice(0, 5);
      return JSON.stringify({
        tags: filtered.length > 0 ? filtered : ['note', 'knowledge']
      });
    }

    if (taskType === 'SUGGEST_TITLE' || prompt.toLowerCase().includes('title')) {
      const words = cleanContent.split(/\s+/).slice(0, 5).join(' ');
      return JSON.stringify({
        suggestedTitle: words.length > 0 ? words.charAt(0).toUpperCase() + words.slice(1) : 'Personal Thought'
      });
    }

    return JSON.stringify({
      answer: `On-device analysis completed: ${cleanContent.slice(0, 100)}...`,
      classification: 'verbatim',
      extractedQuotes: []
    });
  }
}
