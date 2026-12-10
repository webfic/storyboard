import { z } from 'zod';
import {
  StudioTarget,
  studioEntitySchema,
  StudioStageCard,
  StudioSceneStage,
  StudioCardStage,
  StudioStage,
  StudioEntity,
  StudioChatTurn,
  studioChatTurnSchema,
  StudioCreatableKind,
  StudioProposalStatus,
  studioProposalStatusSchema,
  StudioSessionSnapshot,
  StudioSessionSummary,
  StudioSessionSaveRequestPayload,
} from '#model/records/studioChat';
import { uriStringSchema } from '#model/rpc/atoms';
import type { RelationLink } from '#model/format/card';
import type { BibleSubjectKind } from '#model/format/bible';
import { type StudioAgentToolName, studioAgentToolNames } from '#model/contracts/studioAgent';

export const studioTargetSchema: z.ZodType<StudioTarget> = z.object({
  kind: z.enum(['draft', 'scene', 'character', 'background', 'project', 'none']),
  label: z.string().optional(),
  entity: studioEntitySchema.optional(),
  sceneUri: uriStringSchema.optional(),
  draftUri: uriStringSchema.optional(),
  cardUri: uriStringSchema.optional(),
  hasSelection: z.boolean(),
  draftExists: z.boolean().optional(),
});
export const studioStageCardSchema: z.ZodType<StudioStageCard> = z.object({
  kind: z.enum(['character', 'background']),
  name: z.string().min(1),
});
const studioSceneStageShape = {
  kind: z.literal('scene'),
  sceneStem: z.string().min(1),
  title: z.string().optional(),
  draftLength: z.number().int().nonnegative().optional(),
  draftUpdatedAt: z.string().datetime().optional(),
  draftRevision: z.number().int().positive().optional(),
  review: z.enum(['unreviewed', 'clean', 'issues']),
  cards: z.array(studioStageCardSchema),
} satisfies z.ZodRawShape;
export const studioSceneStageSchema: z.ZodType<StudioSceneStage> = z.object(studioSceneStageShape);
export const studioCardStageRelationSchema: z.ZodType<RelationLink> = z.object({
  target: z.string().min(1),
  type: z.string().min(1),
});
const studioCardStageShape = {
  kind: z.literal('card'),
  cardKind: z.enum(['character', 'background']),
  cardId: z.string().min(1),
  name: z.string().min(1),
  role: z.string().optional(),
  relations: z.array(studioCardStageRelationSchema),
  appearsInScenes: z.array(z.string().min(1)),
} satisfies z.ZodRawShape;
export const studioCardStageSchema: z.ZodType<StudioCardStage> = z.object(studioCardStageShape);
export const studioStageSchema: z.ZodType<StudioStage> = z.discriminatedUnion('kind', [
  z.object(studioSceneStageShape),
  z.object(studioCardStageShape),
]);
export interface StudioStageRequestPayload {
  [key: string]: never;
}
export const studioStageRequestPayloadSchema: z.ZodType<StudioStageRequestPayload> = z.object({});
export interface StudioStageResponsePayload {
  stage?:
    | {
        kind: 'scene';
        sceneStem: string;
        review: 'unreviewed' | 'clean' | 'issues';
        cards: StudioStageCard[];
        title?: string;
        draftLength?: number;
        draftUpdatedAt?: string;
        draftRevision?: number;
      }
    | {
        kind: 'card';
        cardKind: BibleSubjectKind;
        cardId: string;
        name: string;
        relations: RelationLink[];
        appearsInScenes: string[];
        role?: string;
      };
}
export const studioStageResponsePayloadSchema: z.ZodType<StudioStageResponsePayload> = z.object({
  stage: studioStageSchema.optional(),
});
export type StudioAgentToolNameValue = StudioAgentToolName;
export const studioAgentToolNameSchema: z.ZodType<StudioAgentToolNameValue> =
  z.enum(studioAgentToolNames);
export interface StudioChatSendRequestPayload {
  entity: StudioEntity;
  instruction: string;
  history: StudioChatTurn[];
  tool?: StudioAgentToolName;
}
export const studioChatSendRequestPayloadSchema: z.ZodType<StudioChatSendRequestPayload> = z.object(
  {
    entity: studioEntitySchema,
    instruction: z.string().min(1),
    history: z.array(studioChatTurnSchema),
    tool: studioAgentToolNameSchema.optional(),
  },
);
export interface StudioChatSendResponsePayload {
  turns: StudioChatTurn[];
}
export const studioChatSendResponsePayloadSchema: z.ZodType<StudioChatSendResponsePayload> =
  z.object({
    turns: z.array(studioChatTurnSchema),
  });
export interface StudioChatCancelRequestPayload {
  [key: string]: never;
}
export const studioChatCancelRequestPayloadSchema: z.ZodType<StudioChatCancelRequestPayload> =
  z.object({});
export const studioCreatableKinds: readonly [StudioCreatableKind, ...StudioCreatableKind[]] = [
  'character',
  'background',
  'scene',
];
export interface StudioCreateRequestPayload {
  kind?: StudioCreatableKind;
  description: string;
}
export const studioCreateRequestPayloadSchema: z.ZodType<StudioCreateRequestPayload> = z.object({
  kind: z.enum(studioCreatableKinds).optional(),
  description: z.string().trim().min(1),
});
export interface StudioCreateResponsePayload {
  ok: boolean;
  message: string;
}
export const studioCreateResponsePayloadSchema: z.ZodType<StudioCreateResponsePayload> = z.object({
  ok: z.boolean(),
  message: z.string(),
});
export interface StudioCreatePendingRequestPayload {
  [key: string]: never;
}
export const studioCreatePendingRequestPayloadSchema: z.ZodType<StudioCreatePendingRequestPayload> =
  z.object({});
export interface StudioCreatePendingResponsePayload {
  kind?: StudioCreatableKind;
}
export const studioCreatePendingResponsePayloadSchema: z.ZodType<StudioCreatePendingResponsePayload> =
  z.object({
    kind: z.enum(studioCreatableKinds).optional(),
  });
export interface StudioChatCancelResponsePayload {
  [key: string]: never;
}
export const studioChatCancelResponsePayloadSchema: z.ZodType<StudioChatCancelResponsePayload> =
  z.object({});
export interface StudioProposalPreviewRequestPayload {
  entity: StudioEntity;
  turn: StudioChatTurn;
}
export const studioProposalPreviewRequestPayloadSchema: z.ZodType<StudioProposalPreviewRequestPayload> =
  z.object({
    entity: studioEntitySchema,
    turn: studioChatTurnSchema,
  });
export interface StudioProposalPreviewResponsePayload {
  shown: boolean;
  message?: string;
}
export const studioProposalPreviewResponsePayloadSchema: z.ZodType<StudioProposalPreviewResponsePayload> =
  z.object({
    shown: z.boolean(),
    message: z.string().optional(),
  });
export interface StudioProposalApplyRequestPayload {
  entity: StudioEntity;
  turn: StudioChatTurn;
}
export const studioProposalApplyRequestPayloadSchema: z.ZodType<StudioProposalApplyRequestPayload> =
  z.object({
    entity: studioEntitySchema,
    turn: studioChatTurnSchema,
  });
export interface StudioProposalApplyResponsePayload {
  status: StudioProposalStatus;
  message: string;
}
export const studioProposalApplyResponsePayloadSchema: z.ZodType<StudioProposalApplyResponsePayload> =
  z.object({
    status: studioProposalStatusSchema,
    message: z.string().min(1),
  });
export interface StudioFollowUpListRequestPayload {
  entity: StudioEntity;
}
export const studioFollowUpListRequestPayloadSchema: z.ZodType<StudioFollowUpListRequestPayload> =
  z.object({
    entity: studioEntitySchema,
  });
export interface StudioPendingFollowUp {
  id: string;
  origin: StudioEntity;
  reason: string;
  instruction: string;
}
export const studioPendingFollowUpSchema: z.ZodType<StudioPendingFollowUp> = z.object({
  id: z.string().min(1),
  origin: studioEntitySchema,
  reason: z.string().min(1),
  instruction: z.string().min(1),
});
export interface StudioFollowUpListResponsePayload {
  followUps: StudioPendingFollowUp[];
}
export const studioFollowUpListResponsePayloadSchema: z.ZodType<StudioFollowUpListResponsePayload> =
  z.object({
    followUps: z.array(studioPendingFollowUpSchema),
  });
export interface StudioFollowUpDismissRequestPayload {
  id: string;
}
export const studioFollowUpDismissRequestPayloadSchema: z.ZodType<StudioFollowUpDismissRequestPayload> =
  z.object({
    id: z.string().min(1),
  });
export interface StudioFollowUpDismissResponsePayload {
  [key: string]: never;
}
export const studioFollowUpDismissResponsePayloadSchema: z.ZodType<StudioFollowUpDismissResponsePayload> =
  z.object({});
export interface StudioFollowUpOpenRequestPayload {
  entity: StudioEntity;
  targetFile: string;
}
export const studioFollowUpOpenRequestPayloadSchema: z.ZodType<StudioFollowUpOpenRequestPayload> =
  z.object({
    entity: studioEntitySchema,
    targetFile: z.string().min(1),
  });
export interface StudioFollowUpOpenResponsePayload {
  opened: boolean;
}
export const studioFollowUpOpenResponsePayloadSchema: z.ZodType<StudioFollowUpOpenResponsePayload> =
  z.object({
    opened: z.boolean(),
  });
export interface StudioChatProgressEventPayload {
  stage: 'thinking' | 'looking-up' | 'validating' | 'idle';
}
export const studioChatProgressEventPayloadSchema: z.ZodType<StudioChatProgressEventPayload> =
  z.object({
    stage: z.enum(['thinking', 'looking-up', 'validating', 'idle']),
  });
const studioSessionSnapshotSchema: z.ZodType<StudioSessionSnapshot> = z.object({
  id: z.string().min(1),
  entity: studioEntitySchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  title: z.string(),
  hasAppliedChanges: z.boolean(),
  turns: z.array(studioChatTurnSchema),
});
const studioSessionSummarySchema: z.ZodType<StudioSessionSummary> = z.object({
  id: z.string().min(1),
  title: z.string(),
  updatedAt: z.string().datetime(),
  turnCount: z.number().int().nonnegative(),
  hasAppliedChanges: z.boolean(),
});
export const studioSessionSaveRequestPayloadSchema: z.ZodType<StudioSessionSaveRequestPayload> =
  z.object({
    id: z.string().min(1),
    entity: studioEntitySchema,
    createdAt: z.string().datetime(),
    hasAppliedChanges: z.boolean(),
    turns: z.array(studioChatTurnSchema).min(1),
  });
export interface StudioSessionSaveResponsePayload {
  [key: string]: never;
}
export const studioSessionSaveResponsePayloadSchema: z.ZodType<StudioSessionSaveResponsePayload> =
  z.object({});
export interface StudioSessionListRequestPayload {
  entity: StudioEntity;
}
export const studioSessionListRequestPayloadSchema: z.ZodType<StudioSessionListRequestPayload> =
  z.object({
    entity: studioEntitySchema,
  });
export interface StudioSessionListResponsePayload {
  sessions: StudioSessionSummary[];
}
export const studioSessionListResponsePayloadSchema: z.ZodType<StudioSessionListResponsePayload> =
  z.object({
    sessions: z.array(studioSessionSummarySchema),
  });
export interface StudioSessionLatestRequestPayload {
  entity: StudioEntity;
}
export const studioSessionLatestRequestPayloadSchema: z.ZodType<StudioSessionLatestRequestPayload> =
  z.object({
    entity: studioEntitySchema,
  });
export interface StudioSessionLatestResponsePayload {
  session?: StudioSessionSnapshot;
}
export const studioSessionLatestResponsePayloadSchema: z.ZodType<StudioSessionLatestResponsePayload> =
  z.object({
    session: studioSessionSnapshotSchema.optional(),
  });
export interface StudioSessionLoadRequestPayload {
  entity: StudioEntity;
  id: string;
}
export const studioSessionLoadRequestPayloadSchema: z.ZodType<StudioSessionLoadRequestPayload> =
  z.object({
    entity: studioEntitySchema,
    id: z.string().min(1),
  });
export interface StudioSessionLoadResponsePayload {
  session?: StudioSessionSnapshot;
}
export const studioSessionLoadResponsePayloadSchema: z.ZodType<StudioSessionLoadResponsePayload> =
  z.object({
    session: studioSessionSnapshotSchema.optional(),
  });
