import {
  ApplyStoryProposals,
  BuildStoryCardsUseCase,
  CompleteStoryScenesUseCase,
} from '@storyboard/story-planning';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface StoryFeatureServices {
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly buildStoryCardsUseCase: BuildStoryCardsUseCase;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
}

export function buildStoryFeatureServices(foundation: EngineFoundation): StoryFeatureServices {
  const { cards, scenes, aiGateway, repositories } = foundation;
  const { workspaceStores } = repositories;

  return {
    applyStoryProposals: new ApplyStoryProposals({ cards, scenes, workspaceStores }),
    buildStoryCardsUseCase: new BuildStoryCardsUseCase({
      aiGateway,
      storyFeatures: repositories.storyFeatures,
    }),
    completeStoryScenesUseCase: new CompleteStoryScenesUseCase({
      aiGateway,
      storyFeatures: repositories.storyFeatures,
    }),
  };
}
