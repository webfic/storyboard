import {
  novelStageNames,
  type NovelRunMode,
  type NovelStageName,
} from '@storyboard/story-contracts';
import type {
  NovelApprovalEventPayload,
  NovelProgressEventPayload,
  StoryboardResponsePayload,
} from '@storyboard/story-rpc';

import { readPayloadFields, type PayloadFields } from '#ui/lib/payloadFields';

export type NovelStageState = 'done' | 'current' | 'waiting';
export type NovelApprovalKind = NovelApprovalEventPayload['kind'];
export type NovelRunFinish = StoryboardResponsePayload<'novel.run'>;

export interface NovelRunModeOption {
  readonly mode: NovelRunMode;
  readonly label: string;
}

export const novelRunModeOptions: readonly NovelRunModeOption[] = [
  { mode: 'auto', label: '끝까지' },
  { mode: 'outline-approval', label: '아웃라인 승인' },
  { mode: 'chapter-approval', label: '장마다 승인' },
  { mode: 'review-approval', label: '검수 뒤 승인' },
];

export const novelApprovalKindLabels: Readonly<Record<NovelApprovalKind, string>> = {
  outline: '아웃라인',
  chapter: '장',
  review: '검수 결과',
};

const approvalKinds: readonly NovelApprovalKind[] = ['outline', 'chapter', 'review'];
const finishOutcomes: readonly NovelRunFinish['outcome'][] = ['completed', 'paused', 'cancelled', 'failed'];
const percentWhole: number = 100;

export function stageStatesOf(
  plan: readonly NovelStageName[],
  doneStages: ReadonlySet<NovelStageName>,
  currentStage: NovelStageName | undefined,
): NovelStageState[] {
  return plan.map((stage: NovelStageName): NovelStageState => {
    if (stage === currentStage) {
      return 'current';
    }
    return doneStages.has(stage) ? 'done' : 'waiting';
  });
}

export function stagesBefore(plan: readonly NovelStageName[], stage: NovelStageName): NovelStageName[] {
  const stageIndex: number = plan.indexOf(stage);
  return stageIndex === -1 ? [] : plan.slice(0, stageIndex);
}

export function budgetPercentOf(costUsd: number, budgetUsd: number): number | undefined {
  if (budgetUsd <= 0) {
    return undefined;
  }
  return Math.min(percentWhole, (costUsd / budgetUsd) * percentWhole);
}

export function parseNovelProgress(payload: unknown): NovelProgressEventPayload | undefined {
  const fields: PayloadFields = readPayloadFields(payload);
  const stage: NovelStageName | undefined = novelStageNames.find(
    (name: NovelStageName): boolean => name === fields.stage,
  );
  if (stage === undefined || typeof fields.message !== 'string') {
    return undefined;
  }
  return { stage, message: fields.message };
}

export function parseNovelApproval(payload: unknown): NovelApprovalEventPayload | undefined {
  const fields: PayloadFields = readPayloadFields(payload);
  const kind: NovelApprovalKind | undefined = approvalKinds.find(
    (candidate: NovelApprovalKind): boolean => candidate === fields.kind,
  );
  if (kind === undefined || typeof fields.approvalId !== 'string' || typeof fields.info !== 'string') {
    return undefined;
  }
  return { approvalId: fields.approvalId, kind, info: fields.info };
}

export function parseNovelSpending(payload: unknown): number | undefined {
  const costUsd: unknown = readPayloadFields(payload).costUsd;
  return typeof costUsd === 'number' && Number.isFinite(costUsd) ? costUsd : undefined;
}

export function parseNovelFinish(payload: unknown): NovelRunFinish | undefined {
  const fields: PayloadFields = readPayloadFields(payload);
  const outcome: NovelRunFinish['outcome'] | undefined = finishOutcomes.find(
    (candidate: NovelRunFinish['outcome']): boolean => candidate === fields.outcome,
  );
  const hasNumbers: boolean = typeof fields.costUsd === 'number' && typeof fields.budgetUsd === 'number';
  if (outcome === undefined || typeof fields.message !== 'string' || !hasNumbers) {
    return undefined;
  }
  return {
    outcome,
    message: fields.message,
    costUsd: Number(fields.costUsd),
    budgetUsd: Number(fields.budgetUsd),
    isOverBudget: fields.isOverBudget === true,
  };
}
