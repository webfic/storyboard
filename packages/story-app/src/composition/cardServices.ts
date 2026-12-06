import {
  ApplyStoryProposals,
  BuildStoryCardsUseCase,
  CardCollectRepository,
  CollectCardProposalsUseCase,
  CompleteStoryScenesUseCase,
  CreateCardUseCase,
  RecommendCardsUseCase,
  RemoveCardUseCase,
  RenameCardUseCase,
  SetCardStatementUseCase,
  UnsetCardStatementUseCase,
  type AiGateway,
} from '@storyboard/story-engine';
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
  const { host, ai, repositories } = foundation;
  const { fileSystem, logger, cards, scenes, caches } = host;
  const aiGateway: AiGateway = ai.gateway;

  return {
    applyStoryProposals: new ApplyStoryProposals({ cards, scenes, caches }),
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
    removeCardUseCase: new RemoveCardUseCase({ cards, scenes, caches }),
    cardCollectRepository: new CardCollectRepository(fileSystem, cards),
  };
}
