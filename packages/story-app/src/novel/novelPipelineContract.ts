import type { AiGateway } from '@storyboard/story-ai';
import type {
  ICardWriterRepository,
  INovelOutlineRepository,
  ISceneSeedRepository,
  NovelRunState,
} from '@storyboard/story-model';
import type {
  NovelRunMode,
  NovelStageName,
} from '@storyboard/story-contracts';
import type {
  StoryUri,
  StoryboardProject,
} from '@storyboard/story-format';
import type { AiProviderRegistry } from '@storyboard/story-ai';
import type { ConfigBridge } from '@storyboard/story-settings';
import type { AssembleManuscriptUseCase } from '#app/manuscript/assembleManuscriptUseCase';
import type { GenerateDraftUseCase } from '#app/drafts/generateDraftUseCase';
import type { ReviseDraftUseCase } from '#app/drafts/reviseDraftUseCase';
import type { SummarizeChaptersUseCase } from '#app/memory/summarizeChaptersUseCase';
import type { INovelReviewRepository, INovelRunStateRepository } from '@storyboard/story-novel';
import type { RevisionPlanRecorder } from '@storyboard/story-drafts';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ReviseSeedIssues } from '@storyboard/story-drafts';

export type NovelAiService = ReturnType<AiGateway['createService']>;

export type NovelApprovalKind = 'outline' | 'chapter' | 'review';

export interface NovelPipelineRunOptions {
  readonly workspaceUri: StoryUri;
  readonly project: StoryboardProject;
  readonly runMode: NovelRunMode;
  readonly resumeState?: NovelRunState;
  readonly reviseMaxIterations: number;
  readonly onProgress: (stage: NovelStageName, message: string) => void;
  readonly requestApproval: (kind: NovelApprovalKind, info: string) => Promise<boolean>;
  readonly shouldCancel: () => boolean;
  readonly shouldPause?: () => boolean;
  readonly stages?: readonly NovelStageName[];
  readonly allowUnconfirmed?: boolean;
}

export interface NovelRunDependencies {
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly providerRegistry: AiProviderRegistry;
  readonly novelRunState: INovelRunStateRepository;
  readonly novelOutline: INovelOutlineRepository;
  readonly sceneSeeds: ISceneSeedRepository;
  readonly novelReviews: INovelReviewRepository;
  readonly cardWriter: ICardWriterRepository;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly collaborators: NovelPipelineCollaborators;
}

export interface NovelPipelineDependencies extends NovelRunDependencies {
  readonly logger: IStoryboardLogger;
}

export type NovelPipelineOutcome = 'completed' | 'paused' | 'cancelled' | 'failed';

export interface NovelPipelineResult {
  readonly outcome: NovelPipelineOutcome;
  readonly message: string;
}

export interface ReviewTarget {
  readonly sceneStem: string;
  readonly seedIssues: ReviseSeedIssues;
}

export interface ReviewStageResult {
  readonly targets: readonly ReviewTarget[];
  readonly highCount: number;
}

export interface NovelPipelineCollaborators {
  readonly assembleManuscriptUseCase: AssembleManuscriptUseCase;
  readonly generateDraftUseCase: GenerateDraftUseCase;
  readonly reviseDraftUseCase: ReviseDraftUseCase;
  readonly summarizeChaptersUseCase: SummarizeChaptersUseCase;
}
