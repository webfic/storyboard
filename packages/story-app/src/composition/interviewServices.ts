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
  const { logger, fileSystem, configBridge, cards, aiGateway, repositories, sceneNarration } =
    foundation;
  const reactionDependencies: ReactionInterviewStrategyDependencies = {
    logger,
    configBridge,
    cards,
    aiGateway,
    sceneRepository: repositories.scenes,
    sceneSidebar: repositories.sceneSidebar,
    project: repositories.project,
    outline: repositories.outline,
    cardSidebar: repositories.cardSidebar,
    noteAbsorb: repositories.noteAbsorb,
    interviews: repositories.interviews,
    sceneNarration,
  };

  return {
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
          sceneRepository: repositories.scenes,
          sceneSidebar: repositories.sceneSidebar,
          project: repositories.project,
          interviews: repositories.interviews,
          sceneNarration,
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
