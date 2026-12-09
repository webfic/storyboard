import type { StoryboardProjectPaths } from '@storyboard/story-model';

import type { ISceneMemoryStores, SceneMemory } from '#memory/ports/memoryRepositories';
import { BackgroundFactConflictStore } from '@storyboard/story-cards';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import {
  BackgroundMemoryStore,
  PersonaMemoryStore,
  SceneDialogueStore,
} from '#memory/stores/cardMemoryStores';
import type { VoiceSampleSettings } from '#memory/rules/dialogueCorpus';
import type { IFileSystem } from '@storyboard/story-host';

export interface SceneMemoryStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly caches: WorkspaceCaches;
  readonly voiceSamples: VoiceSampleSettings;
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
