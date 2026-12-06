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
  const { fileSystem, cards, scenes, caches } = host;

  return {
    applyStoryProposals: new ApplyStoryProposals(host),
    buildStoryCardsUseCase: new BuildStoryCardsUseCase(ai, repositories),
    collectCardProposalsUseCase: new CollectCardProposalsUseCase(ai, repositories),
    completeStoryScenesUseCase: new CompleteStoryScenesUseCase(ai, repositories),
    createCardUseCase: new CreateCardUseCase(repositories),
    recommendCardsUseCase: new RecommendCardsUseCase(host, ai, repositories),
    renameCardUseCase: new RenameCardUseCase(host),
    setCardStatementUseCase: new SetCardStatementUseCase(cards),
    unsetCardStatementUseCase: new UnsetCardStatementUseCase(cards),
    removeCardUseCase: new RemoveCardUseCase({ cards, scenes, caches }),
    cardCollectRepository: new CardCollectRepository(fileSystem, cards),
  };
}
