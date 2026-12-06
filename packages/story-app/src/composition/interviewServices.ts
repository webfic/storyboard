import {
  BackgroundInterviewStrategy,
  CharacterInterviewStrategy,
  DescribeInterviewCoverageUseCase,
  InterviewSessionProtocol,
  NarratorInterviewStrategy,
  type IInterviewRepository,
  type ReactionInterviewStrategyDependencies,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface InterviewServices {
  readonly interviewSessionProtocol: InterviewSessionProtocol;
  readonly interviewRepository: IInterviewRepository;
  readonly describeInterviewCoverageUseCase: DescribeInterviewCoverageUseCase;
}

export function buildInterviewServices(foundation: EngineFoundation): InterviewServices {
  const { logger, fileSystem, configBridge, caches, cards, scenes, aiGateway, repositories } =
    foundation;
  const reactionDependencies: ReactionInterviewStrategyDependencies = {
    logger,
    fileSystem,
    configBridge,
    caches,
    cards,
    scenes,
    aiGateway,
    sceneRepository: repositories.scenes,
    sceneSidebar: repositories.sceneSidebar,
    project: repositories.project,
    outline: repositories.outline,
    cardSidebar: repositories.cardSidebar,
    noteAbsorb: repositories.noteAbsorb,
    interviews: repositories.interviews,
  };

  return {
    interviewSessionProtocol: new InterviewSessionProtocol({
      cards,
      strategies: {
        character: new CharacterInterviewStrategy(reactionDependencies),
        background: new BackgroundInterviewStrategy(reactionDependencies),
        narrator: new NarratorInterviewStrategy({
          logger,
          fileSystem,
          configBridge,
          caches,
          cards,
          scenes,
          aiGateway,
          sceneRepository: repositories.scenes,
          sceneSidebar: repositories.sceneSidebar,
          project: repositories.project,
          interviews: repositories.interviews,
        }),
      },
    }),
    interviewRepository: repositories.interviews,
    describeInterviewCoverageUseCase: new DescribeInterviewCoverageUseCase({
      fileSystem,
      configBridge,
      sceneRepository: repositories.scenes,
      sceneSidebar: repositories.sceneSidebar,
      cardSidebar: repositories.cardSidebar,
      noteAbsorb: repositories.noteAbsorb,
      interviews: repositories.interviews,
    }),
  };
}
