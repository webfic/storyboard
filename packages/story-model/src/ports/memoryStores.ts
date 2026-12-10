import type { CharacterCard, BackgroundCard } from '#model/format/card';
import type { SceneDialogueRecord, VoiceSeeds } from '#model/format/files/sceneDialogue';

export interface IPersonaMemoryStore {
  load(card: CharacterCard): Promise<string | undefined>;
  save(card: CharacterCard, persona: string): Promise<void>;
}

export interface IBackgroundMemoryStore {
  load(card: BackgroundCard): Promise<string | undefined>;
  save(card: BackgroundCard, atmosphere: string): Promise<void>;
}

export interface ISceneDialogueCorpus {
  loadCorpus(): Promise<readonly SceneDialogueRecord[]>;
  loadVoiceSeeds?(): Promise<VoiceSeeds>;
}

export interface ISceneDialogueStore extends ISceneDialogueCorpus {
  save(record: SceneDialogueRecord): Promise<void>;
}
