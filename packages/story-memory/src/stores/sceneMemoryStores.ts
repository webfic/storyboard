import type {
  IBackgroundFactConflictStore,
  ISceneMemoryStores,
  SceneMemory,
  StoryboardProjectPaths,
  VoiceSampleSettings,
  ICardRepository,
  ISceneRepository,
} from '@storyboard/story-model';
import type {
  StoryUri,
} from '@storyboard/story-format';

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
  readonly voiceSamples: VoiceSampleSettings;
  readonly openBackgroundFactConflicts: (workspaceRoot: StoryUri) => IBackgroundFactConflictStore;
}

export class SceneMemoryStores implements ISceneMemoryStores {
  public constructor(private readonly dependencies: SceneMemoryStoresDependencies) {}

  public open(threadPaths: StoryboardProjectPaths, sceneStem: string): SceneMemory {
    return {
      personaStore: new PersonaMemoryStore(this.dependencies, threadPaths, sceneStem),
      backgroundStore: new BackgroundMemoryStore(this.dependencies, threadPaths, sceneStem),
      backgroundFactConflictStore: this.dependencies.openBackgroundFactConflicts(
        threadPaths.workspaceRoot,
      ),
      dialogueStore: new SceneDialogueStore(this.dependencies, threadPaths),
    };
  }
}
