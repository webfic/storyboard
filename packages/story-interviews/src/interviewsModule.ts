import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { ICardSidebarRepository, WorkspaceCards } from '@storyboard/story-cards';
import type { ISceneSidebarRepository, SceneNarrationResolver } from '@storyboard/story-drafts';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { INoteAbsorbRepository } from '@storyboard/story-notes';
import type { IOutlineRepository, IProjectRepository } from '@storyboard/story-planning';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import { InterviewManager } from '#interviews/interviewManager';
import { InterviewRepository } from '#interviews/stores/interviewRepository';
import { BackgroundInterviewStrategy } from '#interviews/useCases/backgroundInterviewStrategy';
import { CharacterInterviewStrategy } from '#interviews/useCases/characterInterviewStrategy';
import { DescribeInterviewCoverageUseCase } from '#interviews/useCases/describeInterviewCoverageUseCase';
import { InterviewSessionProtocol } from '#interviews/useCases/interviewSessionProtocol';
import { NarratorInterviewStrategy } from '#interviews/useCases/narratorInterviewStrategy';
import type { ReactionInterviewStrategyDependencies } from '#interviews/useCases/reactionInterviewStrategy';

export interface InterviewsModuleDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly sceneSidebar: ISceneSidebarRepository;
  readonly cardSidebar: ICardSidebarRepository;
  readonly project: IProjectRepository;
  readonly outline: IOutlineRepository;
  readonly noteAbsorb: INoteAbsorbRepository;
  readonly sceneNarration: SceneNarrationResolver;
}

export function buildInterviewsModule(dependencies: InterviewsModuleDependencies): InterviewManager {
  const { fileSystem, logger, caches, configBridge, aiGateway, cards, scenes } = dependencies;
  const { sceneSidebar, cardSidebar, project, noteAbsorb, sceneNarration } = dependencies;
  const interviews: InterviewRepository = new InterviewRepository({ caches, cards });
  const reactionDependencies: ReactionInterviewStrategyDependencies = {
    logger,
    configBridge,
    cards,
    aiGateway,
    scenes,
    sceneSidebar,
    project,
    outline: dependencies.outline,
    cardSidebar,
    noteAbsorb,
    interviews,
    sceneNarration,
  };

  return new InterviewManager({
    interviewSessionProtocol: new InterviewSessionProtocol({
      cards,
      strategies: {
        character: new CharacterInterviewStrategy(reactionDependencies),
        background: new BackgroundInterviewStrategy(reactionDependencies),
        narrator: new NarratorInterviewStrategy({
          logger,
          configBridge,
          cards,
          aiGateway,
          scenes,
          sceneSidebar,
          project,
          interviews,
          sceneNarration,
        }),
      },
    }),
    interviewRepository: interviews,
    describeInterviewCoverageUseCase: new DescribeInterviewCoverageUseCase({
      fileSystem,
      configBridge,
      scenes,
      sceneSidebar,
      cardSidebar,
      noteAbsorb,
      interviews,
    }),
  });
}
