import {
  type AiGateway,
  isRunBudgetExceeded,
  type UsageMeter,
  type UsageMeterSession,
} from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { RevisionPlanRecorder } from '@storyboard/story-drafts';
import type { DraftManager } from '#app/drafts/draftManager';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ManuscriptManager } from '#app/manuscript/manuscriptManager';
import type { ChapterSummaryLedger } from '@storyboard/story-memory';
import type { MemoryManager } from '#app/memory/memoryManager';
import type { PlanningStores } from '#app/composition/planningStores';
import {
  groupChapterStems,
  type ChapterGroup,
  type SceneSeedRepository,
} from '@storyboard/story-planning';
import type {
  ApplyCompletedScenesResult,
  ApplyStoryProposals,
} from '#app/planning/applyStoryProposals';
import type {
  CompletedStoryScene,
  CompleteStoryScenesProposal,
  CompleteStoryScenesRequest,
  CompleteStoryScenesUseCase,
} from '#app/planning/completeStoryScenesUseCase';
import type {
  GenerateOutlineRequest,
  GenerateOutlineResult,
  GenerateOutlineUseCase,
} from '#app/planning/generateOutlineUseCase';
import type { ProjectManager } from '#app/planning/projectManager';
import type {
  SeedScenesRequest,
  SeedScenesResult,
  SeedScenesUseCase,
} from '#app/planning/seedScenesUseCase';
import type { CardFactReader } from '@storyboard/story-scenes';
import {
  type INovelRunStateRepository,
  NovelReviewRepository,
  NovelRunStateRepository,
} from '@storyboard/story-novel';
import { NovelPipeline } from '#app/novel/novelPipeline';
import {
  type NovelPipelineResult,
  type NovelPipelineRunOptions,
} from '#app/novel/novelPipelineContract';
import type { WorkspaceRunLocks } from '@storyboard/story-workspace';
import type { WorkspaceManager } from '#app/workspace/workspaceManager';
import type { ConfigBridge } from '@storyboard/story-settings';
import {
  type ICardWriterRepository,
  type INovelOutlineRepository,
  isResumable,
  type NovelRunState,
  type WorkspaceRunLockRecord,
  type IChapterDraftSource,
} from '@storyboard/story-model';
import type {
  UsageAmount,
  UsageCacheAmount,
} from '@storyboard/story-contracts';
import type {
  ChapterPlan,
  StoryUri,
} from '@storyboard/story-format';

export interface NovelManagerDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly cardFacts: CardFactReader;
  readonly summaries: ChapterSummaryLedger;
  readonly chapterDrafts: IChapterDraftSource;
  readonly planning: PlanningStores;
  readonly cardWriter: ICardWriterRepository;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly project: Pick<
    ProjectManager,
    'outlineGenerator' | 'sceneSeeder' | 'sceneCompleter' | 'storyProposals'
  >;
  readonly manuscript: Pick<ManuscriptManager, 'assembler'>;
  readonly drafts: Pick<DraftManager, 'draftGenerator' | 'draftReviser'>;
  readonly memory: Pick<MemoryManager, 'summarizer'>;
  readonly workspace: Pick<WorkspaceManager, 'runLocks'>;
}

export interface NovelManagerParts {
  readonly novelPipeline: NovelPipeline;
  readonly generateOutlineUseCase: GenerateOutlineUseCase;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
  readonly seedScenesUseCase: SeedScenesUseCase;
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly novelRunStateRepository: INovelRunStateRepository;
  readonly novelOutline: INovelOutlineRepository;
  readonly sceneSeeds: SceneSeedRepository;
  readonly configBridge: ConfigBridge;
  readonly usageMeter: UsageMeter;
  readonly runLocks: WorkspaceRunLocks;
}

export interface NovelRunRequest extends Omit<NovelPipelineRunOptions, 'reviseMaxIterations'> {
  readonly reviseMaxIterations?: number;
  readonly onSpendingChange?: (reading: UsageAmount) => void;
  readonly onBudgetReached?: () => void;
}

export interface NovelRunSpending {
  readonly costUsd: number;
  readonly budgetUsd: number;
  readonly isOverBudget: boolean;
  readonly cache?: UsageCacheAmount;
}

export interface NovelRunResult extends NovelPipelineResult {
  readonly spending: NovelRunSpending;
}

export class NovelManager {
  public readonly runState: INovelRunStateRepository;
  private readonly deps: NovelManagerParts;

  public constructor(dependencies: NovelManagerDependencies) {
    this.deps = this.buildParts(dependencies);
    this.runState = this.deps.novelRunStateRepository;
  }

  public async run(request: NovelRunRequest): Promise<NovelRunResult> {
    const { configBridge, usageMeter, novelPipeline } = this.deps;
    const budgetUsd: number = configBridge.getRunBudgetUsd();
    const spending: UsageMeterSession = usageMeter.startSession(request.onSpendingChange);
    const isOverBudget = (): boolean => isRunBudgetExceeded(spending.reading(), budgetUsd);
    let hasReportedBudget: boolean = false;

    try {
      const pipelineRun: NovelPipelineResult = await novelPipeline.run({
        ...request,
        reviseMaxIterations: request.reviseMaxIterations ?? configBridge.getReviseMaxIterations(),
        shouldPause: (): boolean => {
          if (isOverBudget()) {
            if (!hasReportedBudget) {
              hasReportedBudget = true;
              request.onBudgetReached?.();
            }

            return true;
          }

          return request.shouldPause?.() ?? false;
        },
      });

      return {
        ...pipelineRun,
        spending: {
          costUsd: spending.reading().costUsd,
          budgetUsd,
          isOverBudget: isOverBudget(),
          ...(spending.reading().cache === undefined ? {} : { cache: spending.reading().cache }),
        },
      };
    } finally {
      spending.stop();
    }
  }

  public readRunBudgetUsd(): number {
    return this.deps.configBridge.getRunBudgetUsd();
  }

  public async findResumableRun(
    workspaceRoot: StoryUri,
    options: { readonly holdsRunLock: boolean },
  ): Promise<NovelRunState | undefined> {
    const state: NovelRunState | undefined = await this.runState.readExisting(workspaceRoot);

    if (state?.status !== 'running') {
      return isResumable(state) ? state : undefined;
    }

    if (options.holdsRunLock) {
      return state;
    }

    const holder: WorkspaceRunLockRecord | undefined =
      await this.deps.runLocks.readHolder(workspaceRoot);

    return holder === undefined ? state : undefined;
  }

  public generateOutline(request: GenerateOutlineRequest): Promise<GenerateOutlineResult> {
    return this.deps.generateOutlineUseCase.execute(request);
  }

  public async readChapterPlan(workspaceRoot: StoryUri): Promise<ChapterPlan | undefined> {
    return (await this.deps.novelOutline.hasChapterPlan(workspaceRoot))
      ? await this.deps.novelOutline.loadChapterPlan(workspaceRoot)
      : undefined;
  }

  public async listChapters(workspaceRoot: StoryUri): Promise<readonly ChapterGroup[]> {
    const plan: ChapterPlan | undefined = await this.readChapterPlan(workspaceRoot);
    if (plan === undefined) {
      return [];
    }

    const sceneStemsByOrder: ReadonlyMap<number, string> =
      await this.deps.sceneSeeds.listSceneStemsByOrder(workspaceRoot);
    return groupChapterStems(plan, sceneStemsByOrder);
  }

  public seedScenes(request: SeedScenesRequest): Promise<SeedScenesResult> {
    return this.deps.seedScenesUseCase.execute(request);
  }

  public completeScenes(request: CompleteStoryScenesRequest): Promise<CompleteStoryScenesProposal> {
    return this.deps.completeStoryScenesUseCase.execute(request);
  }

  public applyCompletedScenes(
    workspaceRoot: StoryUri,
    scenes: readonly CompletedStoryScene[],
  ): Promise<ApplyCompletedScenesResult> {
    return this.deps.applyStoryProposals.applyCompletedScenes(workspaceRoot, scenes);
  }

  private buildParts(dependencies: NovelManagerDependencies): NovelManagerParts {
    const { fileSystem, caches, configBridge, aiGateway, planning, project } = dependencies;
    const novelRunState: NovelRunStateRepository = new NovelRunStateRepository(
      caches,
      planning.project,
    );
    const novelPipeline: NovelPipeline = new NovelPipeline({
      logger: dependencies.logger,
      configBridge,
      aiGateway,
      providerRegistry: aiGateway.registry,
      novelRunState,
      novelOutline: planning.outline,
      sceneSeeds: planning.sceneSeeds,
      novelReviews: new NovelReviewRepository(
        fileSystem,
        dependencies.cardFacts,
        dependencies.summaries,
        dependencies.chapterDrafts,
      ),
      cardWriter: dependencies.cardWriter,
      revisionPlanRecorder: dependencies.revisionPlanRecorder,
      collaborators: {
        assembleManuscriptUseCase: dependencies.manuscript.assembler,
        generateDraftUseCase: dependencies.drafts.draftGenerator,
        reviseDraftUseCase: dependencies.drafts.draftReviser,
        summarizeChaptersUseCase: dependencies.memory.summarizer,
      },
    });

    return {
      novelPipeline,
      generateOutlineUseCase: project.outlineGenerator,
      completeStoryScenesUseCase: project.sceneCompleter,
      seedScenesUseCase: project.sceneSeeder,
      applyStoryProposals: project.storyProposals,
      novelRunStateRepository: novelRunState,
      novelOutline: planning.outline,
      sceneSeeds: planning.sceneSeeds,
      configBridge,
      usageMeter: aiGateway.usage,
      runLocks: dependencies.workspace.runLocks,
    };
  }
}
