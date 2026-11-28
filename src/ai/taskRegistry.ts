import { z } from 'zod';
import type { PrivacyMode } from '../types';

export type TaskType =
  | 'SUMMARIZE_NOTE'
  | 'EXTRACT_TAGS'
  | 'EXTRACT_ACTION_ITEMS'
  | 'SUGGEST_TITLE'
  | 'SYNTHESIZE_MEMORIES'
  | 'ANSWER_QUESTION'
  | 'SECOND_OPINION';

export interface TaskDefinition {
  type: TaskType;
  description: string;
  supportsLocal: boolean;
  supportsCloud: boolean;
  requiresCapsule: boolean;
  defaultMode: PrivacyMode;
  inputSchema: z.ZodTypeAny;
  outputSchema: z.ZodTypeAny;
}

export const SummarizeNoteInputSchema = z.object({
  content: z.string().min(1).max(10000),
});

export const SummarizeNoteOutputSchema = z.object({
  summary: z.string().min(1),
  keyPoints: z.array(z.string()).min(1),
});

export const ExtractTagsInputSchema = z.object({
  content: z.string().min(1).max(10000),
});

export const ExtractTagsOutputSchema = z.object({
  tags: z.array(z.string().regex(/^[\w-]+$/)).max(10),
});

export const SuggestTitleInputSchema = z.object({
  content: z.string().min(1).max(5000),
});

export const SuggestTitleOutputSchema = z.object({
  suggestedTitle: z.string().min(1).max(120),
});

export const ExtractActionItemsInputSchema = z.object({ content: z.string().min(1).max(10000) });
export const ExtractActionItemsOutputSchema = z.object({ actionItems: z.array(z.string()).max(12) });

export const SynthesizeMemoriesInputSchema = z.object({
  topic: z.string().min(1),
  excerpts: z.array(z.string()).min(1),
});

export const SynthesizeMemoriesOutputSchema = z.object({
  synthesis: z.string().min(1),
  discoveredConnections: z.array(z.string()),
  unresolvedQuestions: z.array(z.string()),
});

export const AnswerQuestionInputSchema = z.object({
  question: z.string().min(1),
  contextExcerpts: z.array(z.string()),
});

export const AnswerQuestionOutputSchema = z.object({
  answer: z.string().min(1),
  classification: z.enum([
    'verbatim',
    'source_linked_interpretation',
    'inference',
    'conflicting',
    'insufficient',
  ]),
  extractedQuotes: z.array(z.string()),
  confidenceExplanation: z.string().optional(),
});

export const SecondOpinionInputSchema = z.object({
  question: z.string().min(1).max(2000),
  contextExcerpts: z.array(z.string()).min(1).max(8),
});
export const SecondOpinionClaimSchema = z.object({
  text: z.string().min(1).max(1000),
  quote: z.string().min(1).max(2000),
  noteId: z.string().min(1),
}).strict();
export const SecondOpinionOutputSchema = z.object({ claims: z.array(SecondOpinionClaimSchema).min(1).max(12) }).strict();

export const TASK_REGISTRY: Record<TaskType, TaskDefinition> = {
  SUMMARIZE_NOTE: {
    type: 'SUMMARIZE_NOTE',
    description: 'Summarize a single memory locally without cloud egress',
    supportsLocal: true,
    supportsCloud: true,
    requiresCapsule: false,
    defaultMode: 'LOCAL_ONLY',
    inputSchema: SummarizeNoteInputSchema,
    outputSchema: SummarizeNoteOutputSchema,
  },
  EXTRACT_TAGS: {
    type: 'EXTRACT_TAGS',
    description: 'Extract structured taxonomy tags on-device',
    supportsLocal: true,
    supportsCloud: true,
    requiresCapsule: false,
    defaultMode: 'LOCAL_ONLY',
    inputSchema: ExtractTagsInputSchema,
    outputSchema: ExtractTagsOutputSchema,
  },
  EXTRACT_ACTION_ITEMS: {
    type: 'EXTRACT_ACTION_ITEMS',
    description: 'Extract explicit next steps from a note locally',
    supportsLocal: true,
    supportsCloud: false,
    requiresCapsule: false,
    defaultMode: 'LOCAL_ONLY',
    inputSchema: ExtractActionItemsInputSchema,
    outputSchema: ExtractActionItemsOutputSchema,
  },
  SUGGEST_TITLE: {
    type: 'SUGGEST_TITLE',
    description: 'Generate concise title for an unfinished note',
    supportsLocal: true,
    supportsCloud: true,
    requiresCapsule: false,
    defaultMode: 'LOCAL_ONLY',
    inputSchema: SuggestTitleInputSchema,
    outputSchema: SuggestTitleOutputSchema,
  },
  SYNTHESIZE_MEMORIES: {
    type: 'SYNTHESIZE_MEMORIES',
    description: 'Multi-memory synthesis and project planning via Cloud AI',
    supportsLocal: false,
    supportsCloud: true,
    requiresCapsule: true,
    defaultMode: 'CLOUD_AFTER_APPROVAL',
    inputSchema: SynthesizeMemoriesInputSchema,
    outputSchema: SynthesizeMemoriesOutputSchema,
  },
  ANSWER_QUESTION: {
    type: 'ANSWER_QUESTION',
    description: 'Answer question over memory evidence with strict citation',
    supportsLocal: true,
    supportsCloud: true,
    requiresCapsule: false,
    defaultMode: 'LOCAL_THEN_ASK',
    inputSchema: AnswerQuestionInputSchema,
    outputSchema: AnswerQuestionOutputSchema,
  },
  SECOND_OPINION: {
    type: 'SECOND_OPINION',
    description: 'Provide source-linked cloud claims for an approved private capsule',
    supportsLocal: false,
    supportsCloud: true,
    requiresCapsule: true,
    defaultMode: 'CLOUD_AFTER_APPROVAL',
    inputSchema: SecondOpinionInputSchema,
    outputSchema: SecondOpinionOutputSchema,
  },
};
