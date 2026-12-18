import { readPayloadFields, type PayloadFields } from '#ui/lib/payloadFields';
import type {
  StudioCardStage,
  RelationLink,
  StudioChatStage,
  StudioChatTurn,
  StudioEntity,
  EntityKind,
  StudioPendingFollowUp,
  StudioReviewState,
  StudioSceneStage,
  StudioSessionSnapshot,
  StudioSessionSummary,
  StudioStage,
  StudioStageCard,
  UsageAmount,
  UsageCacheAmount,
  UsageSummaryByEntity,
} from '#ui/lib/types';
import {
  addUsageAmount,
  emptyUsageAmount,
} from '@storyboard/story-contracts';
import type {
  BibleSubjectKind,
} from '@storyboard/story-format';

export function createRequestId(): string {
  return crypto.randomUUID();
}

const emptyUsageSummary: UsageSummaryByEntity = {
  scenes: {},
  characters: {},
  backgrounds: {},
  total: emptyUsageAmount(),
};

function parseStudioEntity(value: unknown): StudioEntity | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate: Partial<StudioEntity> = value as Partial<StudioEntity>;
  const kind: EntityKind | undefined = candidate.kind;

  if (kind !== 'character' && kind !== 'background' && kind !== 'scene' && kind !== 'project') {
    return undefined;
  }

  return typeof candidate.key === 'string' && candidate.key.length > 0
    ? { kind, key: candidate.key }
    : undefined;
}

function parseStudioSessionSnapshot(value: unknown): StudioSessionSnapshot | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate: Partial<StudioSessionSnapshot> = value as Partial<StudioSessionSnapshot>;
  const entity: StudioEntity | undefined = parseStudioEntity(candidate.entity);

  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.createdAt !== 'string' ||
    !entity ||
    !Array.isArray(candidate.turns)
  ) {
    return undefined;
  }

  return {
    id: candidate.id,
    entity,
    createdAt: candidate.createdAt,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : candidate.createdAt,
    title: typeof candidate.title === 'string' ? candidate.title : '',
    hasAppliedChanges: candidate.hasAppliedChanges === true,
    turns: [...(candidate.turns as readonly StudioChatTurn[])],
  };
}

export function parseSessionListPayload(payload: unknown): readonly StudioSessionSummary[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const sessions: unknown = (payload as { sessions?: unknown }).sessions;
  if (!Array.isArray(sessions)) {
    return [];
  }

  return sessions.filter(isStudioSessionSummary);
}

export function parseStagePayload(payload: unknown): StudioStage | undefined {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const stage: unknown = (payload as { stage?: unknown }).stage;
  if (!stage || typeof stage !== 'object') {
    return undefined;
  }

  const kind: unknown = (stage as { kind?: unknown }).kind;

  if (kind === 'card') {
    return parseCardStage(stage as Partial<StudioCardStage>);
  }

  const candidate: Partial<StudioSceneStage> = stage as Partial<StudioSceneStage>;
  if (typeof candidate.sceneStem !== 'string' || candidate.sceneStem.length === 0) {
    return undefined;
  }

  return {
    kind: 'scene',
    sceneStem: candidate.sceneStem,
    title: typeof candidate.title === 'string' ? candidate.title : undefined,
    draftLength: typeof candidate.draftLength === 'number' ? candidate.draftLength : undefined,
    draftUpdatedAt:
      typeof candidate.draftUpdatedAt === 'string' ? candidate.draftUpdatedAt : undefined,
    draftRevision:
      typeof candidate.draftRevision === 'number' ? candidate.draftRevision : undefined,
    review: isStudioReviewState(candidate.review) ? candidate.review : 'unreviewed',
    cards: Array.isArray(candidate.cards) ? candidate.cards.filter(isStudioStageCard) : [],
  };
}

function parseCardStage(candidate: Partial<StudioCardStage>): StudioCardStage | undefined {
  const cardKind: BibleSubjectKind | undefined = candidate.cardKind;

  if (cardKind !== 'character' && cardKind !== 'background') {
    return undefined;
  }

  if (typeof candidate.cardId !== 'string' || typeof candidate.name !== 'string') {
    return undefined;
  }

  return {
    kind: 'card',
    cardKind,
    cardId: candidate.cardId,
    name: candidate.name,
    role: typeof candidate.role === 'string' ? candidate.role : undefined,
    relations: Array.isArray(candidate.relations)
      ? candidate.relations.filter(isStudioCardStageRelation)
      : [],
    appearsInScenes: Array.isArray(candidate.appearsInScenes)
      ? candidate.appearsInScenes.filter((stem): stem is string => typeof stem === 'string')
      : [],
  };
}

function isStudioCardStageRelation(value: unknown): value is RelationLink {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate: Partial<RelationLink> = value as Partial<RelationLink>;
  return typeof candidate.target === 'string' && typeof candidate.type === 'string';
}

function isStudioReviewState(value: unknown): value is StudioReviewState {
  return value === 'unreviewed' || value === 'clean' || value === 'issues';
}

function isStudioStageCard(value: unknown): value is StudioStageCard {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate: Partial<StudioStageCard> = value as Partial<StudioStageCard>;
  return (
    (candidate.kind === 'character' || candidate.kind === 'background') &&
    typeof candidate.name === 'string' &&
    candidate.name.length > 0
  );
}

export function parseSessionLoadPayload(payload: unknown): StudioSessionSnapshot | undefined {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  return parseStudioSessionSnapshot((payload as { session?: unknown }).session);
}

function isStudioSessionSummary(value: unknown): value is StudioSessionSummary {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate: Partial<StudioSessionSummary> = value as Partial<StudioSessionSummary>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.updatedAt === 'string' &&
    typeof candidate.turnCount === 'number' &&
    typeof candidate.hasAppliedChanges === 'boolean'
  );
}

export function parseChatSendPayload(payload: unknown): readonly StudioChatTurn[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const turns: unknown = (payload as { turns?: unknown }).turns;

  return Array.isArray(turns) ? (turns as readonly StudioChatTurn[]) : [];
}

export function parseProposalApplyPayload(payload: unknown): {
  readonly status: 'applied' | 'failed';
  readonly message: string;
} {
  const candidate: PayloadFields = readPayloadFields(payload);

  const message: string =
    typeof candidate.message === 'string' ? candidate.message : '적용하지 못했습니다';

  return candidate.status === 'applied'
    ? { status: 'applied', message }
    : { status: 'failed', message };
}

export function parsePendingFollowUpsPayload(payload: unknown): readonly StudioPendingFollowUp[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const followUps: unknown = (payload as { followUps?: unknown }).followUps;

  return Array.isArray(followUps)
    ? (followUps as readonly StudioPendingFollowUp[]).filter(isPendingFollowUp)
    : [];
}

function isPendingFollowUp(value: unknown): value is StudioPendingFollowUp {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate: Partial<StudioPendingFollowUp> = value as Partial<StudioPendingFollowUp>;

  return (
    typeof candidate.id === 'string' &&
    typeof candidate.reason === 'string' &&
    typeof candidate.instruction === 'string' &&
    parseStudioEntity(candidate.origin) !== undefined
  );
}

export function parseProgressPayload(payload: unknown): StudioChatStage {
  const stage: PayloadFields = readPayloadFields(payload);

  return stage.stage === 'thinking' ||
    stage.stage === 'looking-up' ||
    stage.stage === 'invoking' ||
    stage.stage === 'validating'
    ? stage.stage
    : 'idle';
}

export function parseUsageChangedPayload(payload: unknown): UsageSummaryByEntity {
  return normalizeUsageSummary(payload);
}

export function sumUsageMap(usageByKey: Readonly<Record<string, UsageAmount>>): UsageAmount {
  return Object.values(usageByKey).reduce(addUsageAmount, emptyUsageAmount());
}

export function usageAmountOf(
  usageByKey: Readonly<Record<string, UsageAmount>>,
  key: string,
): UsageAmount {
  return usageByKey[key] ?? emptyUsageAmount();
}

function normalizeUsageAmount(value: unknown): UsageAmount | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const amount: Partial<UsageAmount> = value as Partial<UsageAmount>;

  if (!Number.isFinite(amount.costUsd) || !Number.isFinite(amount.tokens)) {
    return undefined;
  }

  const cache: UsageCacheAmount | undefined = amount.cache;
  const hasCache: boolean =
    cache !== undefined &&
    Number.isFinite(cache.promptTokens) &&
    Number.isFinite(cache.cachedTokens) &&
    Number.isFinite(cache.savedUsd);

  return {
    costUsd: amount.costUsd as number,
    tokens: amount.tokens as number,
    hasUnpricedUsage: amount.hasUnpricedUsage === true,
    ...(hasCache && cache !== undefined
      ? {
          cache: {
            promptTokens: cache.promptTokens,
            cachedTokens: cache.cachedTokens,
            savedUsd: cache.savedUsd,
          },
        }
      : {}),
  };
}

function normalizeUsageMap(value: unknown): Readonly<Record<string, UsageAmount>> {
  if (!value || typeof value !== 'object') {
    return {};
  }

  const normalized: Record<string, UsageAmount> = {};

  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const amount: UsageAmount | undefined = normalizeUsageAmount(raw);

    if (amount) {
      normalized[key] = amount;
    }
  }

  return normalized;
}

function normalizeUsageSummary(value: unknown): UsageSummaryByEntity {
  if (!value || typeof value !== 'object') {
    return emptyUsageSummary;
  }

  const summary: Partial<UsageSummaryByEntity> = value as Partial<UsageSummaryByEntity>;

  return {
    scenes: normalizeUsageMap(summary.scenes),
    characters: normalizeUsageMap(summary.characters),
    backgrounds: normalizeUsageMap(summary.backgrounds),
    total: normalizeUsageAmount(summary.total) ?? emptyUsageAmount(),
  };
}

