import type { AiGateway } from '@storyboard/story-ai';
import type { IWorkspaceStores, WorkspaceCaches } from '@storyboard/story-cache';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import { CardManager } from '#cards/cardManager';
import type {
  ICardRecommendationRepository,
  ICardWriterRepository,
} from '#cards/ports/cardRepositories';
import type { ICardReferenceHolder } from '#cards/ports/cardReferenceHolder';
import type { ICardSidebarRepository } from '#cards/ports/cardSidebarRepository';
import type { INarratorCardRepository } from '#cards/ports/narratorCardRepository';
import type { IStudioProposalApplier } from '#cards/ports/studioProposalApplier';
import { CardCollectRepository } from '#cards/stores/cardCollectRepository';
import { CardSidebarRepository } from '#cards/stores/cardSidebarRepository';
import { CardWriterRepository } from '#cards/stores/cardWriterRepository';
import { NarratorCardRepository } from '#cards/stores/narratorCardRepository';
import { WorkspaceCards } from '#cards/stores/workspaceCards';
import { CardPendingChangesDesk } from '#cards/useCases/cardPendingChanges';
import { CollectCardProposalsUseCase } from '#cards/useCases/collectCardProposalsUseCase';
import { CreateCardUseCase } from '#cards/useCases/createCardUseCase';
import { RecommendCardsUseCase } from '#cards/useCases/recommendCardsUseCase';
import { RemoveCardUseCase } from '#cards/useCases/removeCardUseCase';
import { RenameCardUseCase } from '#cards/useCases/renameCardUseCase';
import { SetCardStatementUseCase } from '#cards/useCases/setCardStatementUseCase';
import { UnsetCardStatementUseCase } from '#cards/useCases/unsetCardStatementUseCase';

export interface CardStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly logger: IStoryboardLogger;
}

export interface CardStores {
  readonly bundles: WorkspaceCards;
  readonly writer: ICardWriterRepository;
  readonly sidebar: ICardSidebarRepository;
  readonly narrators: INarratorCardRepository;
  readonly collect: CardCollectRepository;
}

export interface CardsModuleDependencies {
  readonly stores: CardStores;
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly workspaceStores: IWorkspaceStores;
  readonly referenceHolders: readonly ICardReferenceHolder[];
  readonly studioProposals: IStudioProposalApplier;
  readonly recommendations: ICardRecommendationRepository;
}

export function buildCardStores(dependencies: CardStoresDependencies): CardStores {
  const { fileSystem } = dependencies;
  const bundles: WorkspaceCards = new WorkspaceCards(dependencies);

  return {
    bundles,
    writer: new CardWriterRepository(fileSystem, bundles),
    sidebar: new CardSidebarRepository(bundles),
    narrators: new NarratorCardRepository(bundles),
    collect: new CardCollectRepository(fileSystem, bundles),
  };
}

export function buildCardsModule(dependencies: CardsModuleDependencies): CardManager {
  const { stores, fileSystem, caches, logger, aiGateway, workspaceStores } = dependencies;
  const cards: WorkspaceCards = stores.bundles;

  return new CardManager({
    createCardUseCase: new CreateCardUseCase({ cardWriter: stores.writer }),
    recommendCardsUseCase: new RecommendCardsUseCase({
      logger,
      aiGateway,
      cardRecommendations: dependencies.recommendations,
    }),
    renameCardUseCase: new RenameCardUseCase({ logger, cards }),
    collectCardProposalsUseCase: new CollectCardProposalsUseCase({
      aiGateway,
      cardCollect: stores.collect,
    }),
    cardSidebarRepository: stores.sidebar,
    narratorCardRepository: stores.narrators,
    cardCollectRepository: stores.collect,
    fileSystem,
    caches,
    cards,
    setCardStatementUseCase: new SetCardStatementUseCase(cards),
    unsetCardStatementUseCase: new UnsetCardStatementUseCase(cards),
    removeCardUseCase: new RemoveCardUseCase({
      cards,
      referenceHolders: dependencies.referenceHolders,
      workspaceStores,
    }),
    cardPendingChanges: new CardPendingChangesDesk({
      cards,
      workspaceStores,
      applier: dependencies.studioProposals,
    }),
  });
}
