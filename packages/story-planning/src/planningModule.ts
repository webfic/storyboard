import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import type { SceneStores } from '@storyboard/story-scenes';
import { OutlineRepository } from '#planning/stores/outlineRepository';
import { ProjectRepository } from '#planning/stores/projectRepository';
import { SceneSeedRepository } from '#planning/stores/sceneSeedRepository';
import { StoryFeatureRepository } from '#planning/stores/storyFeatureRepository';
import type { IProjectRepository } from '@storyboard/story-model';

export interface PlanningStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
  readonly scenes: SceneStores;
}

export interface PlanningStores {
  readonly project: IProjectRepository;
  readonly outline: OutlineRepository;
  readonly sceneSeeds: SceneSeedRepository;
  readonly storyFeatures: StoryFeatureRepository;
}

export function buildPlanningStores(dependencies: PlanningStoresDependencies): PlanningStores {
  const { fileSystem, cards, scenes } = dependencies;

  return {
    project: new ProjectRepository(fileSystem),
    outline: new OutlineRepository(fileSystem, cards, scenes.chapters),
    sceneSeeds: new SceneSeedRepository(scenes.bundles),
    storyFeatures: new StoryFeatureRepository(fileSystem, cards, scenes.bundles, scenes.cardFacts),
  };
}
