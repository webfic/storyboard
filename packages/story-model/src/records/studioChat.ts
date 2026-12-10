import { z } from 'zod';
import type { EntityKind } from '#model/contracts/aiTypes';
import type { BibleSubjectKind } from '#model/format/bible';
import type { RelationLink } from '#model/format/card';
import type {
  StudioValidationState,
  StudioValidationWarning,
  StudioValidationVerdict,
} from '#model/contracts/studioValidation';
import type {
  StudioCardFieldChange,
  StudioDraftReplacement,
  StudioPatch,
  StudioAgentEntityKind,
} from '#model/contracts/studioAgent';

export const studioEntityKindSchema: z.ZodType<EntityKind> = z.enum([
  'character',
  'background',
  'narrator',
  'scene',
  'project',
]);

export interface StudioEntity {
  kind: EntityKind;
  key: string;
}

export const studioEntitySchema: z.ZodType<StudioEntity> = z.object({
  kind: studioEntityKindSchema,
  key: z.string().min(1),
});

export interface StudioTarget {
  kind: 'character' | 'scene' | 'background' | 'project' | 'draft' | 'none';
  hasSelection: boolean;
  label?: string;
  entity?: StudioEntity;
  sceneUri?: string;
  draftUri?: string;
  cardUri?: string;
  draftExists?: boolean;
}

export interface StudioStageCard {
  kind: BibleSubjectKind;
  name: string;
}

export interface StudioSceneStage {
  kind: 'scene';
  sceneStem: string;
  review: 'unreviewed' | 'clean' | 'issues';
  cards: StudioStageCard[];
  title?: string;
  draftLength?: number;
  draftUpdatedAt?: string;
  draftRevision?: number;
}

export interface StudioCardStage {
  kind: 'card';
  cardKind: BibleSubjectKind;
  cardId: string;
  name: string;
  relations: RelationLink[];
  appearsInScenes: string[];
  role?: string;
}

export type StudioStage = StudioSceneStage | StudioCardStage;

export type StudioProposalStatus = 'pending' | 'applied' | 'rejected' | 'failed';

export const studioProposalStatusSchema: z.ZodType<StudioProposalStatus> = z.enum([
  'pending',
  'applied',
  'rejected',
  'failed',
]);

export const studioValidationStateSchema: z.ZodType<StudioValidationState> = z.enum([
  'pass',
  'warn',
  'skipped',
]);

export const studioValidationWarningSchema: z.ZodType<StudioValidationWarning> = z.object({
  message: z.string().min(1),
  source: z.string().optional(),
});

export const studioValidationSchema: z.ZodType<StudioValidationVerdict> = z.object({
  state: studioValidationStateSchema,
  warnings: z.array(studioValidationWarningSchema),
});

export const studioCardFieldChangeSchema: z.ZodType<StudioCardFieldChange> = z.object({
  field: z.string().min(1),
  value: z.union([z.string(), z.array(z.string()), z.array(z.record(z.string(), z.string()))]),
});

export const studioDraftReplacementSchema: z.ZodType<StudioDraftReplacement> = z.object({
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
  oldText: z.string(),
  newText: z.string(),
});

export const studioPatchSchema: z.ZodType<StudioPatch> = z.discriminatedUnion('target', [
  z.object({ target: z.literal('card'), changes: z.array(studioCardFieldChangeSchema).min(1) }),
  z.object({
    target: z.literal('draft'),
    replacements: z.array(studioDraftReplacementSchema).min(1),
  }),
]);

export interface StudioFollowUpTarget {
  kind: StudioAgentEntityKind;
  key: string;
  reason: string;
  instruction: string;
  targetFile: string;
}

export const studioFollowUpTargetSchema: z.ZodType<StudioFollowUpTarget> = z.object({
  kind: z.enum(['character', 'background', 'scene']),
  key: z.string().min(1),
  reason: z.string().min(1),
  instruction: z.string().min(1),
  targetFile: z.string().min(1),
});

export interface StudioUserTurn {
  id: string;
  role: 'user';
  text: string;
}

const studioUserTurnSchema: z.ZodType<StudioUserTurn> = z.object({
  id: z.string().min(1),
  role: z.literal('user'),
  text: z.string(),
});

export interface StudioSayTurn {
  id: string;
  role: 'assistant';
  kind: 'say';
  message: string;
  followUps?: StudioFollowUpTarget[];
}

const studioSayTurnSchema: z.ZodType<StudioSayTurn> = z.object({
  id: z.string().min(1),
  role: z.literal('assistant'),
  kind: z.literal('say'),
  message: z.string(),
  followUps: z.array(studioFollowUpTargetSchema).optional(),
});

export interface StudioAskTurn {
  id: string;
  role: 'assistant';
  kind: 'ask';
  question: string;
  options: string[];
}

const studioAskTurnSchema: z.ZodType<StudioAskTurn> = z.object({
  id: z.string().min(1),
  role: z.literal('assistant'),
  kind: z.literal('ask'),
  question: z.string(),
  options: z.array(z.string()),
});

export interface StudioProposalTurn {
  id: string;
  role: 'assistant';
  kind: 'proposal';
  summary: string;
  message?: string;
  targetFile: string;
  patch: StudioPatch;
  baselineHash: string;
  validation: StudioValidationVerdict;
  status: StudioProposalStatus;
  errorMessage?: string;
  followUps?: StudioFollowUpTarget[];
}

const studioProposalTurnSchema: z.ZodType<StudioProposalTurn> = z.object({
  id: z.string().min(1),
  role: z.literal('assistant'),
  kind: z.literal('proposal'),
  summary: z.string().min(1),
  message: z.string().optional(),
  targetFile: z.string().min(1),
  patch: studioPatchSchema,
  baselineHash: z.string().min(1),
  validation: studioValidationSchema,
  status: studioProposalStatusSchema,
  errorMessage: z.string().optional(),
  followUps: z.array(studioFollowUpTargetSchema).optional(),
});

export interface StudioResultTurn {
  id: string;
  role: 'assistant';
  kind: 'result';
  message: string;
}

const studioResultTurnSchema: z.ZodType<StudioResultTurn> = z.object({
  id: z.string().min(1),
  role: z.literal('assistant'),
  kind: z.literal('result'),
  message: z.string().min(1),
});

export type StudioChatTurn =
  | StudioUserTurn
  | StudioSayTurn
  | StudioAskTurn
  | StudioProposalTurn
  | StudioResultTurn;

export const studioChatTurnSchema: z.ZodType<StudioChatTurn> = z.union([
  studioUserTurnSchema,
  studioSayTurnSchema,
  studioAskTurnSchema,
  studioProposalTurnSchema,
  studioResultTurnSchema,
]);

export type StudioCreatableKind = 'character' | 'background' | 'scene';

export interface StudioSessionSnapshot {
  id: string;
  entity: StudioEntity;
  createdAt: string;
  updatedAt: string;
  title: string;
  hasAppliedChanges: boolean;
  turns: StudioChatTurn[];
}

export interface StudioSessionSummary {
  id: string;
  title: string;
  updatedAt: string;
  turnCount: number;
  hasAppliedChanges: boolean;
}

export interface StudioSessionSaveRequestPayload {
  id: string;
  entity: StudioEntity;
  createdAt: string;
  hasAppliedChanges: boolean;
  turns: StudioChatTurn[];
}
