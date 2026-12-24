import type { DraftWarning } from '@storyboard/story-model';
import type { SceneStageId } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { SceneGenerationPipelineStage } from '#drafts/pipeline/sceneGenerationTypes';

export function emptyDraftBodyMessage(sceneStem: string): string {
  return `모델이 빈 본문을 돌려줘 초안을 저장하지 않았습니다. 기존 초안은 그대로입니다: ${sceneStem}`;
}

export interface GenerateDraftRequest {
  readonly sceneUri: StoryUri;
  readonly force: boolean;
  readonly onPipelineProgress?: (
    stage: SceneGenerationPipelineStage,
    current: number,
    total: number,
  ) => void;
  readonly onSaving?: () => void;
  readonly onDraftSaved?: (draft: GeneratedDraft, onReviewChecksSent: () => void) => Promise<void>;
  readonly shouldCancel?: () => boolean;
  readonly skipSceneBeats?: boolean;
  readonly suppressLoggerPanel?: boolean;
  readonly reviseFollows?: ReviseFollowing;
  readonly allowUnconfirmed?: boolean;
}

export type ReviseFollowing = 'always' | 'when-enabled';

export interface DraftRunReuse {
  readonly stages: readonly SceneStageId[];
  readonly expansionSections: number;
}

export interface DraftRunStop {
  readonly failedStage?: SceneStageId;
  readonly failedSection?: number;
  readonly isResumable: boolean;
}

export interface BeatLocationSource {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly beats: readonly string[];
}

export interface GeneratedDraft {
  readonly ok: true;
  readonly kind: 'generated';
  readonly draftUri: StoryUri;
  readonly warnings: readonly DraftWarning[];
  readonly traceRunId?: string;
  readonly beatSegments?: readonly (readonly number[])[];
  readonly beatsToLocate?: BeatLocationSource;
  readonly reused?: DraftRunReuse;
}

export type GenerateDraftResult =
  | GeneratedDraft
  | { readonly ok: true; readonly kind: 'cache_hit'; readonly draftUri: StoryUri }
  | ({
      readonly ok: false;
      readonly kind: 'failed';
      readonly message: string;
      readonly reason?: 'usage-limit' | 'unconfirmed';
    } & Partial<DraftRunStop>)
  | ({ readonly ok: false; readonly kind: 'cancelled' } & Partial<DraftRunStop>);
