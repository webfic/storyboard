import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';

export interface NoteStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
}

export interface NoteStores {
  readonly absorb: NoteAbsorbRepository;
}

export function buildNoteStores(dependencies: NoteStoresDependencies): NoteStores {
  const { fileSystem, caches, cards, scenes } = dependencies;

  return { absorb: new NoteAbsorbRepository(fileSystem, cards, scenes, caches) };
}
