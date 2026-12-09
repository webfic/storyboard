import type { AiGateway } from '@storyboard/story-ai';
import type { IWorkspaceStores } from '@storyboard/story-cache';
import type {
  ICardWriterRepository,
  INarratorCardRepository,
  WorkspaceCards,
} from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import type { IProjectRepository } from '#planning/ports/planningRepositories';
import { ProjectManager } from '#planning/projectManager';
import { OutlineRepository } from '#planning/stores/outlineRepository';
import { ProjectRepository } from '#planning/stores/projectRepository';
import { SceneSeedRepository } from '#planning/stores/sceneSeedRepository';
import { StoryFeatureRepository } from '#planning/stores/storyFeatureRepository';
import { ApplyStoryProposals } from '#planning/useCases/applyStoryProposals';
import { BuildStoryCardsUseCase } from '#planning/useCases/buildStoryCardsUseCase';
import { CompleteStoryScenesUseCase } from '#planning/useCases/completeStoryScenesUseCase';
import { GenerateOutlineUseCase } from '#planning/useCases/generateOutlineUseCase';
import { SeedScenesUseCase } from '#planning/useCases/seedScenesUseCase';
import { UpdateProjectContractUseCase } from '#planning/useCases/updateProjectContractUseCase';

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

export interface PlanningModuleDependencies {
  readonly stores: PlanningStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly cardWriter: ICardWriterRepository;
  readonly narratorCards: INarratorCardRepository;
  readonly workspaceStores: IWorkspaceStores;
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

export function buildPlanningModule(dependencies: PlanningModuleDependencies): ProjectManager {
  const { stores, fileSystem, logger, aiGateway, cards, scenes, cardWriter } = dependencies;

  return new ProjectManager({
    fileSystem,
    updateProjectContractUseCase: new UpdateProjectContractUseCase({
      logger,
      project: stores.project,
      narratorCards: dependencies.narratorCards,
    }),
    buildStoryCardsUseCase: new BuildStoryCardsUseCase({
      aiGateway,
      storyFeatures: stores.storyFeatures,
    }),
    applyStoryProposals: new ApplyStoryProposals({
      cards,
      scenes,
      workspaceStores: dependencies.workspaceStores,
    }),
    completeStoryScenesUseCase: new CompleteStoryScenesUseCase({
      aiGateway,
      storyFeatures: stores.storyFeatures,
    }),
    generateOutlineUseCase: new GenerateOutlineUseCase({
      logger,
      aiGateway,
      outline: stores.outline,
      novelOutline: stores.outline,
      cardWriter,
    }),
    seedScenesUseCase: new SeedScenesUseCase({
      logger,
      fileSystem,
      sceneSeeds: stores.sceneSeeds,
      novelOutline: stores.outline,
    }),
  });
}
