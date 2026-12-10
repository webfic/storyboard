import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { DraftManager, RevisionPlanRecorder } from '@storyboard/story-drafts';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ManuscriptManager } from '@storyboard/story-manuscript';
import type { ChapterSummaryLedger, MemoryManager } from '@storyboard/story-memory';
import type { PlanningStores, ProjectManager } from '@storyboard/story-planning';
import type { CardFactReader } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import type { WorkspaceManager } from '@storyboard/story-workspace';
import { NovelManager } from '#novel/novelManager';
import { NovelReviewRepository } from '#novel/stores/novelReviewRepository';
import { NovelRunStateRepository } from '#novel/stores/novelRunStateRepository';
import { NovelPipeline } from '#novel/useCases/novelPipeline';
import type { ICardWriterRepository } from '@storyboard/story-model';

export interface NovelModuleDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly cardFacts: CardFactReader;
  readonly summaries: ChapterSummaryLedger;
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

export function buildNovelModule(dependencies: NovelModuleDependencies): NovelManager {
  const { fileSystem, caches, configBridge, aiGateway, planning, project } = dependencies;
  const novelRunState: NovelRunStateRepository = new NovelRunStateRepository(fileSystem, caches);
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

  return new NovelManager({
    novelPipeline,
    generateOutlineUseCase: project.outlineGenerator,
    completeStoryScenesUseCase: project.sceneCompleter,
    seedScenesUseCase: project.sceneSeeder,
    applyStoryProposals: project.storyProposals,
    novelRunStateRepository: novelRunState,
    novelOutline: planning.outline,
    configBridge,
    usageMeter: aiGateway.usage,
    runLocks: dependencies.workspace.runLocks,
  });
}
