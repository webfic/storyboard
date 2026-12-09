import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { MemoryManager } from '@storyboard/story-memory';
import type { WorkspaceRunLockOwner } from '@storyboard/story-model';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { IResourceOverrideLoader } from '#workspace/ports/resourceOverrideLoader';
import { WorkspaceRunLocks } from '#workspace/stores/workspaceRunLock';
import { RunGate } from '#workspace/useCases/runGate';
import { WorkspaceManager } from '#workspace/workspaceManager';

export interface WorkspaceModuleDependencies {
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly memory: Pick<MemoryManager, 'sealStoryState'>;
  readonly resourceOverrides: IResourceOverrideLoader;
  readonly lockOwner: WorkspaceRunLockOwner;
}

export function buildWorkspaceModule(dependencies: WorkspaceModuleDependencies): WorkspaceManager {
  const { fileSystem, logger, caches, cards, scenes, memory, resourceOverrides } = dependencies;
  const runLocks: WorkspaceRunLocks = new WorkspaceRunLocks({ caches });

  return new WorkspaceManager({
    fileSystem,
    logger,
    caches,
    cards,
    scenes,
    memory,
    resourceOverrides,
    runLocks,
    runGate: new RunGate({ runLocks, owner: dependencies.lockOwner }),
  });
}
