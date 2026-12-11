import {
  type ISceneMemoryStores,
  type SceneMemory,
  type StoryboardProjectPaths,
  type VoiceSampleSettings,
  type ICardRepository,
  type ISceneRepository,
} from '@storyboard/story-model';

import { BackgroundFactConflictStore } from '@storyboard/story-cards';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import {
  BackgroundMemoryStore,
  PersonaMemoryStore,
  SceneDialogueStore,
} from '#memory/stores/cardMemoryStores';
import type { IFileSystem } from '@storyboard/story-host';

export interface SceneMemoryStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly cards: ICardRepository;
  readonly scenes: ISceneRepository;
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
