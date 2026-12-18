import { z } from 'zod';

import {
  novelRunModes,
  novelStageNames,
  type NovelRunMode,
  type NovelStageName,
} from '@storyboard/story-contracts';

export type NovelRunOutcome = 'completed' | 'paused' | 'cancelled' | 'failed';
export type NovelApprovalKind = 'outline' | 'chapter' | 'review';

const novelRunModeSchema: z.ZodType<NovelRunMode> = z.enum(novelRunModes);
const novelStageNameSchema: z.ZodType<NovelStageName> = z.enum(novelStageNames);

export interface NovelStageRow {
  name: NovelStageName;
  label: string;
}
const novelStageRowSchema: z.ZodType<NovelStageRow> = z.object({
  name: novelStageNameSchema,
  label: z.string(),
});

export interface NovelResumableRun {
  runMode: NovelRunMode;
  completedStages: NovelStageName[];
  lastError?: string;
}
const novelResumableRunSchema: z.ZodType<NovelResumableRun> = z.object({
  runMode: novelRunModeSchema,
  completedStages: z.array(novelStageNameSchema),
  lastError: z.string().optional(),
});

export interface NovelStatusRequestPayload {
  [key: string]: never;
}
export const novelStatusRequestPayloadSchema: z.ZodType<NovelStatusRequestPayload> = z.object({});
export interface NovelStatusResponsePayload {
  stages: NovelStageRow[];
  budgetUsd: number;
  isRunning: boolean;
  resumable?: NovelResumableRun;
}
export const novelStatusResponsePayloadSchema: z.ZodType<NovelStatusResponsePayload> = z.object({
  stages: z.array(novelStageRowSchema),
  budgetUsd: z.number().nonnegative(),
  isRunning: z.boolean(),
  resumable: novelResumableRunSchema.optional(),
});

export interface NovelRunRequestPayload {
  runMode: NovelRunMode;
  shouldResume: boolean;
}
export const novelRunRequestPayloadSchema: z.ZodType<NovelRunRequestPayload> = z.object({
  runMode: novelRunModeSchema,
  shouldResume: z.boolean(),
});
export interface NovelRunResponsePayload {
  outcome: NovelRunOutcome;
  message: string;
  costUsd: number;
  budgetUsd: number;
  isOverBudget: boolean;
}
export const novelRunResponsePayloadSchema: z.ZodType<NovelRunResponsePayload> = z.object({
  outcome: z.enum(['completed', 'paused', 'cancelled', 'failed']),
  message: z.string(),
  costUsd: z.number().nonnegative(),
  budgetUsd: z.number().nonnegative(),
  isOverBudget: z.boolean(),
});

export interface NovelPauseRequestPayload {
  [key: string]: never;
}
export const novelPauseRequestPayloadSchema: z.ZodType<NovelPauseRequestPayload> = z.object({});
export interface NovelPauseResponsePayload {
  isRunning: boolean;
}
export const novelPauseResponsePayloadSchema: z.ZodType<NovelPauseResponsePayload> = z.object({
  isRunning: z.boolean(),
});

export interface NovelApproveRequestPayload {
  approvalId: string;
  isApproved: boolean;
}
export const novelApproveRequestPayloadSchema: z.ZodType<NovelApproveRequestPayload> = z.object({
  approvalId: z.string().trim().min(1),
  isApproved: z.boolean(),
});
export interface NovelApproveResponsePayload {
  isWaiting: boolean;
}
export const novelApproveResponsePayloadSchema: z.ZodType<NovelApproveResponsePayload> = z.object({
  isWaiting: z.boolean(),
});

export interface NovelProgressEventPayload {
  stage: NovelStageName;
  message: string;
}

export interface NovelApprovalEventPayload {
  approvalId: string;
  kind: NovelApprovalKind;
  info: string;
}

export interface NovelSpendingEventPayload {
  costUsd: number;
}
