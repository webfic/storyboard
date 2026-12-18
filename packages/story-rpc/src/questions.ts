import { z } from 'zod';

import type {
  StudioQuestionAnswer,
  StudioQuestionChoice,
  StudioQuestionKind,
  StudioQuestionPicks,
  StudioQuestionScope,
  StudioQuestionView,
} from '@storyboard/story-contracts';

const studioQuestionKinds: readonly [StudioQuestionKind, ...StudioQuestionKind[]] = ['scene', 'chronology', 'confirmation'];
const textSchema: z.ZodType<string> = z.string().trim().min(1);

const studioQuestionScopeSchema: z.ZodType<StudioQuestionScope> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('scene'), stem: textSchema }),
  z.object({ kind: z.literal('project') }),
]);

const studioQuestionAnswerSchema: z.ZodType<StudioQuestionAnswer> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), number: z.number().int().min(1) }),
  z.object({ kind: z.literal('written'), text: textSchema }),
  z.object({ kind: z.literal('picks'), numbers: z.array(z.number().int().min(0)) }),
]);

const studioQuestionChoiceSchema: z.ZodType<StudioQuestionChoice> = z.object({
  number: z.number().int(),
  label: z.string(),
});

const studioQuestionPicksSchema: z.ZodType<StudioQuestionPicks> = z.object({
  mode: z.enum(['keep', 'drop']),
  items: z.array(z.string()),
});

const studioQuestionViewSchema: z.ZodType<StudioQuestionView> = z.object({
  kind: z.enum(studioQuestionKinds),
  id: z.string(),
  title: z.string(),
  text: z.string(),
  notes: z.array(z.string()),
  choices: z.array(studioQuestionChoiceSchema),
  writeHint: z.string().optional(),
  picks: studioQuestionPicksSchema.optional(),
});

export interface QuestionsListRequestPayload {
  scope: StudioQuestionScope;
}

export const questionsListRequestPayloadSchema: z.ZodType<QuestionsListRequestPayload> = z.object({
  scope: studioQuestionScopeSchema,
});

export interface QuestionsListResponsePayload {
  ok: boolean;
  message?: string;
  questions: StudioQuestionView[];
  notes: string[];
}

export const questionsListResponsePayloadSchema: z.ZodType<QuestionsListResponsePayload> = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  questions: z.array(studioQuestionViewSchema),
  notes: z.array(z.string()),
});

export interface QuestionsAnswerRequestPayload {
  scope: StudioQuestionScope;
  kind: StudioQuestionKind;
  id: string;
  answer: StudioQuestionAnswer;
}

export const questionsAnswerRequestPayloadSchema: z.ZodType<QuestionsAnswerRequestPayload> = z.object({
  scope: studioQuestionScopeSchema,
  kind: z.enum(studioQuestionKinds),
  id: textSchema,
  answer: studioQuestionAnswerSchema,
});

export interface QuestionsAnswerResponsePayload {
  ok: boolean;
  message?: string;
  lines: string[];
  questions: StudioQuestionView[];
  notes: string[];
}

export const questionsAnswerResponsePayloadSchema: z.ZodType<QuestionsAnswerResponsePayload> = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  lines: z.array(z.string()),
  questions: z.array(studioQuestionViewSchema),
  notes: z.array(z.string()),
});
