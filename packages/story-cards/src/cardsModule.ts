import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import { CardCollectRepository } from '#cards/stores/cardCollectRepository';
import { CardSidebarRepository } from '#cards/stores/cardSidebarRepository';
import { CardWriterRepository } from '#cards/stores/cardWriterRepository';
import { NarratorCardRepository } from '#cards/stores/narratorCardRepository';
import { WorkspaceCards } from '#cards/stores/workspaceCards';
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
