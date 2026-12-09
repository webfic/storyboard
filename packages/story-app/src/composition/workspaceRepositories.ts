import type { CardStores, ICardWriterRepository } from '@storyboard/story-cards';
import type { SceneStores } from '@storyboard/story-scenes';
import type { MemoryStores } from '@storyboard/story-memory';
import {
  NovelReviewRepository,
  NovelRunStateRepository,
  type INovelReviewRepository,
  type INovelRunStateRepository,
} from '@storyboard/story-engine';
import type {
  INovelOutlineRepository,
  IProjectRepository,
  ISceneSeedRepository,
  PlanningStores,
} from '@storyboard/story-planning';
import { type IWorkspaceStores } from '@storyboard/story-cache';
import { type IFileSystem } from '@storyboard/story-host';
import { type WorkspaceCaches } from '@storyboard/story-cache';

export interface WorkspaceRepositories {
  readonly sceneSeeds: ISceneSeedRepository;
  readonly workspaceStores: IWorkspaceStores;
  readonly project: IProjectRepository;
  readonly novelOutline: INovelOutlineRepository;
  readonly novelRunState: INovelRunStateRepository;
  readonly novelReviews: INovelReviewRepository;
  readonly cardWriter: ICardWriterRepository;
}

export interface WorkspaceRepositoryDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cardStores: CardStores;
  readonly sceneStores: SceneStores;
  readonly planningStores: PlanningStores;
  readonly memoryStores: MemoryStores;
  readonly workspaceStores: IWorkspaceStores;
}

export function buildWorkspaceRepositories(
  dependencies: WorkspaceRepositoryDependencies,
): WorkspaceRepositories {
  const { fileSystem, caches, cardStores, sceneStores, planningStores, memoryStores } =
    dependencies;

  return {
    sceneSeeds: planningStores.sceneSeeds,
    workspaceStores: dependencies.workspaceStores,
    project: planningStores.project,
    novelOutline: planningStores.outline,
    novelRunState: new NovelRunStateRepository(fileSystem, caches),
    novelReviews: new NovelReviewRepository(fileSystem, sceneStores.cardFacts, memoryStores.summaries),
    cardWriter: cardStores.writer,
  };
}
