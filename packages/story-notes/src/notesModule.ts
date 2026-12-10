import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { SecretStore } from '@storyboard/story-settings';
import { NoteManager } from '#notes/noteManager';
import { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';
import { NoteSourceProvider } from '#notes/stores/noteSourceProvider';
import type { NoteHttpFetch } from '#notes/stores/notionNoteSource';
import { ApplyNoteAbsorbUseCase } from '#notes/useCases/applyNoteAbsorbUseCase';
import { CollectNotesUseCase } from '#notes/useCases/collectNotesUseCase';
import { ExportNotesUseCase } from '#notes/useCases/exportNotesUseCase';
import { PlanNoteAbsorbUseCase } from '#notes/useCases/planNoteAbsorbUseCase';
import { SynopsisCandidateDesk } from '#notes/useCases/synopsisCandidateDesk';
import type {
  ICardWriterRepository,
  IOutlineRepository,
  IStoryFeatureRepository,
} from '@storyboard/story-model';

export interface NoteStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
}

export interface NoteStores {
  readonly absorb: NoteAbsorbRepository;
}

export interface NotesModuleDependencies {
  readonly stores: NoteStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly secretStore: SecretStore;
  readonly fetch: NoteHttpFetch;
  readonly cards: WorkspaceCards;
  readonly cardWriter: ICardWriterRepository;
  readonly storyFeatures: IStoryFeatureRepository;
  readonly outline: IOutlineRepository;
}

export function buildNoteStores(dependencies: NoteStoresDependencies): NoteStores {
  const { fileSystem, caches, cards, scenes } = dependencies;

  return { absorb: new NoteAbsorbRepository(fileSystem, cards, scenes, caches) };
}

export function buildNotesModule(dependencies: NotesModuleDependencies): NoteManager {
  const { stores, fileSystem, logger, aiGateway, secretStore, storyFeatures } = dependencies;
  const noteAbsorb: NoteAbsorbRepository = stores.absorb;

  return new NoteManager({
    collectNotesUseCase: new CollectNotesUseCase({
      noteSources: new NoteSourceProvider({ fileSystem, secretStore, fetch: dependencies.fetch }),
      noteAbsorb,
    }),
    planNoteAbsorbUseCase: new PlanNoteAbsorbUseCase({
      logger,
      aiGateway,
      storyFeatures,
      noteAbsorb,
    }),
    applyNoteAbsorbUseCase: new ApplyNoteAbsorbUseCase({
      logger,
      cards: dependencies.cards,
      cardWriter: dependencies.cardWriter,
      noteAbsorb,
    }),
    synopsisCandidateDesk: new SynopsisCandidateDesk(noteAbsorb),
    exportNotesUseCase: new ExportNotesUseCase({
      logger,
      fileSystem,
      storyFeatures,
      outline: dependencies.outline,
    }),
    secretStore,
  });
}
