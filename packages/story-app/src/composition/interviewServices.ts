import {
  BackgroundInterviewStrategy,
  CharacterInterviewStrategy,
  DescribeInterviewCoverageUseCase,
  InterviewSessionProtocol,
  NarratorInterviewStrategy,
  type IInterviewRepository,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface InterviewServices {
  readonly interviewSessionProtocol: InterviewSessionProtocol;
  readonly interviewRepository: IInterviewRepository;
  readonly describeInterviewCoverageUseCase: DescribeInterviewCoverageUseCase;
}

export function buildInterviewServices(foundation: EngineFoundation): InterviewServices {
  const { host, ai, repositories } = foundation;

  return {
    interviewSessionProtocol: new InterviewSessionProtocol({
      cards: host.cards,
      strategies: {
        character: new CharacterInterviewStrategy(host, ai, repositories),
        background: new BackgroundInterviewStrategy(host, ai, repositories),
        narrator: new NarratorInterviewStrategy(host, ai, repositories),
      },
    }),
    interviewRepository: repositories.interviews,
    describeInterviewCoverageUseCase: new DescribeInterviewCoverageUseCase(host, repositories),
  };
}
