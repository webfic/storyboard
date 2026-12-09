import {
  ApplyStoryProposals,
  BuildStoryCardsUseCase,
  CompleteStoryScenesUseCase,
} from '@storyboard/story-engine';
import {
  CardCollectRepository,
  CollectCardProposalsUseCase,
  CreateCardUseCase,
  RecommendCardsUseCase,
  RemoveCardUseCase,
  RenameCardUseCase,
  SetCardStatementUseCase,
  UnsetCardStatementUseCase,
} from '@storyboard/story-cards';
import type { EngineFoundation } from '#app/composition/engineFoundation';

export interface CardServices {
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly buildStoryCardsUseCase: BuildStoryCardsUseCase;
  readonly collectCardProposalsUseCase: CollectCardProposalsUseCase;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
  readonly createCardUseCase: CreateCardUseCase;
  readonly recommendCardsUseCase: RecommendCardsUseCase;
  readonly renameCardUseCase: RenameCardUseCase;
  readonly setCardStatementUseCase: SetCardStatementUseCase;
  readonly unsetCardStatementUseCase: UnsetCardStatementUseCase;
  readonly removeCardUseCase: RemoveCardUseCase;
  readonly cardCollectRepository: CardCollectRepository;
}

export function buildCardServices(foundation: EngineFoundation): CardServices {
  const { fileSystem, logger, cards, scenes, aiGateway, repositories } = foundation;
  const { workspaceStores } = repositories;

  return {
    applyStoryProposals: new ApplyStoryProposals({ cards, scenes, workspaceStores }),
    buildStoryCardsUseCase: new BuildStoryCardsUseCase({
      aiGateway,
      storyFeatures: repositories.storyFeatures,
    }),
    collectCardProposalsUseCase: new CollectCardProposalsUseCase({
      aiGateway,
      cardCollect: repositories.cardCollect,
    }),
    completeStoryScenesUseCase: new CompleteStoryScenesUseCase({
      aiGateway,
      storyFeatures: repositories.storyFeatures,
    }),
    createCardUseCase: new CreateCardUseCase({ cardWriter: repositories.cardWriter }),
    recommendCardsUseCase: new RecommendCardsUseCase({
      logger,
      aiGateway,
      cardRecommendations: repositories.cardRecommendations,
    }),
    renameCardUseCase: new RenameCardUseCase({ logger, cards }),
    setCardStatementUseCase: new SetCardStatementUseCase(cards),
    unsetCardStatementUseCase: new UnsetCardStatementUseCase(cards),
    removeCardUseCase: new RemoveCardUseCase({ cards, scenes, workspaceStores }),
    cardCollectRepository: new CardCollectRepository(fileSystem, cards),
  };
}
