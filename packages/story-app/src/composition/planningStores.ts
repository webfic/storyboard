import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import type { SceneStores } from '#app/composition/sceneStores';
import { ChronologyRepository } from '@storyboard/story-chronology';
import {
  OutlineRepository,
  ProjectRepository,
  SceneSeedRepository,
  StoryFeatureRepository,
} from '@storyboard/story-planning';
import type { IChronologyRepository, INarratorCardRepository, IProjectRepository } from '@storyboard/story-model';

export interface PlanningStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
  readonly narratorCards: INarratorCardRepository;
  readonly scenes: SceneStores;
}

export interface PlanningStores {
  readonly project: IProjectRepository;
  readonly chronology: IChronologyRepository;
  readonly outline: OutlineRepository;
  readonly sceneSeeds: SceneSeedRepository;
  readonly storyFeatures: StoryFeatureRepository;
}

export function buildPlanningStores(dependencies: PlanningStoresDependencies): PlanningStores {
  const { fileSystem, cards, scenes } = dependencies;

  return {
    project: new ProjectRepository(fileSystem),
    chronology: new ChronologyRepository(fileSystem),
    outline: new OutlineRepository(fileSystem, cards, scenes.chapters, dependencies.narratorCards),
    sceneSeeds: new SceneSeedRepository(scenes.bundles),
    storyFeatures: new StoryFeatureRepository(fileSystem, cards, scenes.bundles, scenes.cardFacts),
  };
}
