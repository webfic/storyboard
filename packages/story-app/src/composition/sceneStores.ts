import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import {
  CardFactReader,
  CardRecommendationRepository,
  ChapterOutlineStore,
  type ISceneRenumberer,
  SceneCardReferences,
  SceneRenumberer,
  WorkspaceScenes,
} from '@storyboard/story-scenes';
import type { ICardRecommendationRepository, ICardReferenceHolder } from '@storyboard/story-model';

export interface SceneStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
}

export interface SceneStores {
  readonly bundles: WorkspaceScenes;
  readonly chapters: ChapterOutlineStore;
  readonly renumberer: ISceneRenumberer;
  readonly cardFacts: CardFactReader;
  readonly cardReferences: ICardReferenceHolder;
  readonly cardRecommendations: ICardRecommendationRepository;
}

export function buildSceneStores(dependencies: SceneStoresDependencies): SceneStores {
  const { fileSystem, caches, cards } = dependencies;
  const bundles: WorkspaceScenes = new WorkspaceScenes({ fileSystem, caches, cards });

  return {
    bundles,
    chapters: new ChapterOutlineStore({ fileSystem, scenes: bundles, caches }),
    renumberer: new SceneRenumberer({ fileSystem, caches, scenes: bundles }),
    cardFacts: new CardFactReader({ cards, scenes: bundles }),
    cardReferences: new SceneCardReferences({ scenes: bundles }),
    cardRecommendations: new CardRecommendationRepository(fileSystem, cards, bundles),
  };
}
