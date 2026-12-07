import type { StoryboardProjectPaths } from '@storyboard/story-model';

import type {
  ISceneMemoryStores,
  SceneMemory,
} from '#engine/application/drafts/draftRepositories';
import { BackgroundFactConflictStore } from '#engine/persistence/backgroundFactConflictStore';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import {
  BackgroundMemoryStore,
  PersonaMemoryStore,
  SceneDialogueStore,
} from '#engine/persistence/cardMemoryStores';
import type { IFileSystem } from '#engine/ports/fileSystem';

export interface SceneMemoryStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly caches: WorkspaceCaches;
}

export class SceneMemoryStores implements ISceneMemoryStores {
  public constructor(private readonly dependencies: SceneMemoryStoresDependencies) {}

  public open(threadPaths: StoryboardProjectPaths, sceneStem: string): SceneMemory {
    return {
      personaStore: new PersonaMemoryStore(this.dependencies, threadPaths, sceneStem),
      backgroundStore: new BackgroundMemoryStore(this.dependencies, threadPaths, sceneStem),
      backgroundFactConflictStore: new BackgroundFactConflictStore(
        this.dependencies.caches,
        threadPaths.workspaceRoot,
      ),
      dialogueStore: new SceneDialogueStore(this.dependencies, threadPaths),
    };
  }
}
