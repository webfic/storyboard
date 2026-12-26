import { z } from 'zod';

import {
  STORYBOARD_RELATIVE_PATHS,
  type PipelineStageDefinition,
  type ToldChronology,
  type ToldTimetableBeat,
} from '@storyboard/story-format';

import type { CallLimits } from '#contracts/contracts/callLimits';

export const generationTraceFormatVersion: number = 2;

export type TraceRunStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface TraceRunOutcome {
  readonly status: TraceRunStatus;
  readonly failureMessage?: string;
}

export interface TraceRunSubject {
  readonly sceneStem?: string;
  readonly sceneId?: string;
}

export interface TraceRunHeader {
  readonly version: number;
  readonly runId: string;
  readonly kind: string;
  readonly status: TraceRunStatus;
  readonly startedAt: string;
  readonly endedAt?: string;
  readonly subject: TraceRunSubject;
  readonly callLimits?: CallLimits;
  readonly failureMessage?: string;
}

export interface TraceSectionIndexes {
  readonly skeletonCallIndex?: number;
  readonly expansionSectionIndex?: number;
  readonly revisionSectionIndex?: number;
  readonly sectionIndex?: number;
}

export interface TraceCallTag extends TraceSectionIndexes {
  readonly stage?: string;
  readonly subject?: string;
  readonly beatIds?: readonly string[];
  readonly attempt?: number;
  readonly retryReason?: string;
}

export interface TraceTextRef {
  readonly hash: string;
  readonly charCount: number;
}

export interface TraceCallMessage extends TraceTextRef {
  readonly role: string;
}

export interface TraceCallParameters {
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly reasoningEffort?: string;
}

export interface TraceCallResponse extends TraceTextRef {
  readonly isTruncated: boolean;
  readonly stopReason?: string;
}

export interface TraceCallUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadInputTokens?: number;
  readonly cacheCreationInputTokens?: number;
}

export interface TraceCallRecord {
  readonly sequence: number;
  readonly taskName: string;
  readonly providerId?: string;
  readonly model?: string;
  readonly startedAt: string;
  readonly durationMs: number;
  readonly parameters: TraceCallParameters;
  readonly messages: readonly TraceCallMessage[];
  readonly response?: TraceCallResponse;
  readonly errorMessage?: string;
  readonly usage?: TraceCallUsage;
  readonly costUsd?: number;
  readonly tag?: TraceCallTag;
}

export interface TracePipelinePlan {
  readonly pipeline: string;
  readonly stageIds: readonly string[];
  readonly catalog: readonly PipelineStageDefinition[];
  readonly timetable?: readonly ToldTimetableBeat[];
  readonly castNames?: Readonly<Record<string, string>>;
  readonly chronology?: ToldChronology;
}

export type DraftGenerationStepId =
  | 'resolveSceneBeats'
  | 'refreshChapterSummaries'
  | 'updateStoryState'
  | 'reviseLoop'
  | 'checkFinalBeats'
  | 'locateBeats';

export const draftGenerationTraceKind: string = 'draft-generate';
export const draftRevisionTraceKind: string = 'draft-revise';

export type TraceStageStatus = 'completed' | 'failed';

export interface TraceStageRecord {
  readonly sequence: number;
  readonly stageId: string;
  readonly status: TraceStageStatus;
  readonly startedAt: string;
  readonly durationMs: number;
  readonly callCount: number;
  readonly errorMessage?: string;
}

export type TraceEventKind =
  | 'output-rejected'
  | 'output-kept-despite-violations'
  | 'text-trimmed'
  | 'scene-breaks-restored'
  | 'section-measured'
  | 'text-measured'
  | 'beats-checked'
  | 'dialogue-polished'
  | 'revision-checked'
  | 'revision-accepted'
  | 'revision-rejected'
  | 'stage-reused'
  | 'section-reused'
  | 'warning';

export type TraceBeatStatus = 'present' | 'missing' | 'reversed';

export interface TraceBeatVerdict {
  readonly number: number;
  readonly text: string;
  readonly status: TraceBeatStatus;
}

export interface TraceDialogueLineChange {
  readonly number: number;
  readonly before: string;
  readonly after: string;
  readonly isKept: boolean;
  readonly reasons?: readonly string[];
}

export type TraceSectionLengthName = 'target' | 'skeleton' | 'expanded' | 'final' | 'before' | 'after';

export interface TraceEventRecord extends TraceSectionIndexes {
  readonly sequence: number;
  readonly kind: TraceEventKind;
  readonly recordedAt: string;
  readonly stage?: string;
  readonly attempt?: number;
  readonly rule?: string;
  readonly reasons?: readonly string[];
  readonly message?: string;
  readonly before?: TraceTextRef;
  readonly after?: TraceTextRef;
  readonly lengths?: Readonly<Partial<Record<TraceSectionLengthName, number>>>;
  readonly beats?: readonly TraceBeatVerdict[];
  readonly beatNumbers?: readonly number[];
  readonly startOffset?: number;
  readonly subject?: string;
  readonly lines?: readonly TraceDialogueLineChange[];
}

export const traceRunHeaderSchema: z.ZodType<TraceRunHeader> = z.object({
  version: z.number().int(),
  runId: z.string().min(1),
  kind: z.string().min(1),
  status: z.enum(['running', 'completed', 'failed', 'cancelled']),
  startedAt: z.string(),
  endedAt: z.string().optional(),
  subject: z.object({ sceneStem: z.string().optional(), sceneId: z.string().optional() }),
  callLimits: z
    .object({ stage: z.number().int(), providers: z.record(z.string(), z.number().int()) })
    .optional(),
  failureMessage: z.string().optional(),
});

const sequenceDigitCount: number = 5;

export function traceRunRelativeDirectory(runId: string): string {
  return `${STORYBOARD_RELATIVE_PATHS.traceDirectory}/${runId}`;
}

export function traceRunHeaderRelativePath(runId: string): string {
  return `${traceRunRelativeDirectory(runId)}/run.json`;
}

export function traceCallRelativePath(runId: string, sequence: number): string {
  return `${traceRunRelativeDirectory(runId)}/calls/${String(sequence).padStart(sequenceDigitCount, '0')}.json`;
}

export function tracePlanRelativePath(runId: string): string {
  return `${traceRunRelativeDirectory(runId)}/plan.json`;
}

export function traceStageRelativePath(runId: string, sequence: number): string {
  return `${traceRunRelativeDirectory(runId)}/stages/${String(sequence).padStart(sequenceDigitCount, '0')}.json`;
}

export function traceEventRelativePath(runId: string, sequence: number): string {
  return `${traceRunRelativeDirectory(runId)}/events/${String(sequence).padStart(sequenceDigitCount, '0')}.json`;
}

export function traceBlobRelativePath(runId: string, hash: string): string {
  return `${traceRunRelativeDirectory(runId)}/blobs/${hash}.txt`;
}
