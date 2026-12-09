import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { CardManager, WorkspaceCards } from '@storyboard/story-cards';
import type { DraftStores } from '@storyboard/story-drafts';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ChapterSummaryLedger } from '@storyboard/story-memory';
import type { ProjectManager } from '@storyboard/story-planning';
import type { SceneManager, WorkspaceScenes } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import { StudioManager } from '#studio/studioManager';
import { StudioContextRepository } from '#studio/stores/studioContextRepository';
import { StudioFollowUpRepository } from '#studio/stores/studioFollowUpRepository';
import { StudioSessionRepository } from '#studio/stores/studioSessionRepository';
import { StudioCardAuditor } from '#studio/useCases/studioCardAuditor';
import { StudioChatUseCase } from '#studio/useCases/studioChatUseCase';
import { StudioCreateUseCase } from '#studio/useCases/studioCreateUseCase';
import { StudioEditUseCase } from '#studio/useCases/studioEditUseCase';
import { StudioProposalApplier } from '#studio/useCases/studioProposalApplier';

export interface StudioStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly summaries: ChapterSummaryLedger;
  readonly drafts: DraftStores;
}

export interface StudioStores {
  readonly context: StudioContextRepository;
  readonly followUps: StudioFollowUpRepository;
  readonly proposalApplier: StudioProposalApplier;
}

export interface StudioModuleDependencies {
  readonly stores: StudioStores;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly cardDesk: Pick<CardManager, 'creator'>;
  readonly sceneDesk: Pick<SceneManager, 'creator'>;
  readonly project: Pick<ProjectManager, 'checkFormat'>;
}

export function buildStudioStores(dependencies: StudioStoresDependencies): StudioStores {
  const { fileSystem, logger, cards, scenes, summaries, drafts } = dependencies;
  const context: StudioContextRepository = new StudioContextRepository(
    fileSystem,
    drafts.revisionPlanRecorder,
    cards,
    scenes,
    summaries,
    drafts.draftHistoryArchiver,
  );
  const followUps: StudioFollowUpRepository = new StudioFollowUpRepository(fileSystem);

  return {
    context,
    followUps,
    proposalApplier: new StudioProposalApplier({
      fileSystem,
      logger,
      context,
      followUps,
      revisions: drafts.draftHistoryArchiver,
    }),
  };
}

export function buildStudioModule(dependencies: StudioModuleDependencies): StudioManager {
  const { stores, logger, caches, configBridge, aiGateway, cards, scenes } = dependencies;
  const studioChatUseCase: StudioChatUseCase = new StudioChatUseCase({ logger, aiGateway });
  const studioSessionRepository: StudioSessionRepository = new StudioSessionRepository({
    caches,
    cards,
    scenes,
  });
  const studioEditUseCase: StudioEditUseCase = new StudioEditUseCase({
    chat: studioChatUseCase,
    context: stores.context,
    sessions: studioSessionRepository,
    applier: stores.proposalApplier,
  });

  return new StudioManager({
    studioChatUseCase,
    studioContextRepository: stores.context,
    studioSessionRepository,
    studioFollowUpRepository: stores.followUps,
    studioProposalApplier: stores.proposalApplier,
    studioEditUseCase,
    studioCreateUseCase: new StudioCreateUseCase({
      createCard: dependencies.cardDesk.creator,
      createScene: dependencies.sceneDesk.creator,
      edit: studioEditUseCase,
      cards,
      aiGateway,
      logger,
    }),
    studioCardAuditor: new StudioCardAuditor({ aiGateway }),
    configBridge,
    project: dependencies.project,
  });
}
