import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { ICardReferenceHolder, WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { ISceneRenumberer } from '#scenes/ports/sceneRepositories';
import type { ISceneRenameFollower } from '#scenes/ports/sceneRenameFollower';
import { SceneManager } from '#scenes/sceneManager';
import { CardFactReader } from '#scenes/stores/cardFactReader';
import { CardRecommendationRepository } from '#scenes/stores/cardRecommendationRepository';
import { ChapterOutlineStore } from '#scenes/stores/chapterOutlineStore';
import { SceneCardReferences } from '#scenes/stores/sceneCardReferences';
import { SceneRenumberer } from '#scenes/stores/sceneRenumberer';
import { WorkspaceScenes } from '#scenes/stores/workspaceScenes';
import { CreateSceneUseCase } from '#scenes/useCases/createSceneUseCase';
import { EditSceneBeatUseCase } from '#scenes/useCases/editSceneBeatUseCase';
import { MoveSceneUseCase } from '#scenes/useCases/moveSceneUseCase';
import { RemoveSceneUseCase } from '#scenes/useCases/removeSceneUseCase';
import { RenameSceneUseCase } from '#scenes/useCases/renameSceneUseCase';
import { SetSceneTargetLengthUseCase } from '#scenes/useCases/setSceneTargetLengthUseCase';
import type { ICardRecommendationRepository } from '@storyboard/story-model';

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

export interface ScenesModuleDependencies {
  readonly stores: SceneStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly cards: WorkspaceCards;
  readonly renameFollowers: readonly ISceneRenameFollower[];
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

export function buildScenesModule(dependencies: ScenesModuleDependencies): SceneManager {
  const { stores, fileSystem, logger, cards } = dependencies;
  const scenes: WorkspaceScenes = stores.bundles;
  const sceneRenumberer: ISceneRenumberer = stores.renumberer;

  return new SceneManager({
    createSceneUseCase: new CreateSceneUseCase({ logger, scenes, sceneRenumberer }),
    renameSceneUseCase: new RenameSceneUseCase({
      logger,
      fileSystem,
      scenes,
      sceneRenumberer,
      renameFollowers: dependencies.renameFollowers,
    }),
    moveSceneUseCase: new MoveSceneUseCase({ logger, scenes, sceneRenumberer }),
    removeSceneUseCase: new RemoveSceneUseCase({
      logger,
      fileSystem,
      cards,
      scenes,
      sceneRenumberer,
    }),
    setSceneTargetLengthUseCase: new SetSceneTargetLengthUseCase({ logger, scenes }),
    editSceneBeatUseCase: new EditSceneBeatUseCase({ logger, scenes }),
  });
}
