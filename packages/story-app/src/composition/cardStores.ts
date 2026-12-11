import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import {
  CardCollectRepository,
  CardSidebarRepository,
  CardWriterRepository,
  NarratorCardRepository,
  WorkspaceCards,
} from '@storyboard/story-cards';
import type {
  ICardSidebarRepository,
  ICardWriterRepository,
  INarratorCardRepository,
} from '@storyboard/story-model';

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
