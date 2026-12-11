import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { SecretStore } from '@storyboard/story-settings';
import type { NoteStores } from '#notes/notesModule';
import type { NoteAbsorbRepository } from '#notes/stores/noteAbsorbRepository';
import { NoteSourceProvider } from '#notes/stores/noteSourceProvider';
import type { NoteHttpFetch } from '#notes/stores/notionNoteSource';
import {
  type ApplyNoteAbsorbRequest,
  type ApplyNoteAbsorbResult,
  ApplyNoteAbsorbUseCase,
} from '#notes/useCases/applyNoteAbsorbUseCase';
import {
  type CollectNotesRequest,
  type CollectNotesResult,
  CollectNotesUseCase,
} from '#notes/useCases/collectNotesUseCase';
import {
  type ExportNotesRequest,
  type ExportNotesResult,
  ExportNotesUseCase,
} from '#notes/useCases/exportNotesUseCase';
import {
  type NoteAbsorbEstimate,
  type PlanNoteAbsorbRequest,
  type PlanNoteAbsorbResult,
  PlanNoteAbsorbUseCase,
} from '#notes/useCases/planNoteAbsorbUseCase';
import {
  type ApplySynopsisCandidateResult,
  SynopsisCandidateDesk,
} from '#notes/useCases/synopsisCandidateDesk';
import type {
  ICardWriterRepository,
  IOutlineRepository,
  IStoryFeatureRepository,
  NoteBundle,
  NoteSynopsisCandidate,
  StoryUri,
} from '@storyboard/story-model';

export interface NoteManagerDependencies {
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

export class NoteManager {
  private readonly secretStore: SecretStore;
  private readonly collectNotesUseCase: CollectNotesUseCase;
  private readonly planNoteAbsorbUseCase: PlanNoteAbsorbUseCase;
  private readonly applyNoteAbsorbUseCase: ApplyNoteAbsorbUseCase;
  private readonly synopsisCandidateDesk: SynopsisCandidateDesk;
  private readonly exportNotesUseCase: ExportNotesUseCase;

  public constructor(dependencies: NoteManagerDependencies) {
    const { stores, fileSystem, logger, aiGateway, secretStore, storyFeatures } = dependencies;
    const noteAbsorb: NoteAbsorbRepository = stores.absorb;

    this.secretStore = secretStore;
    this.collectNotesUseCase = new CollectNotesUseCase({
      noteSources: new NoteSourceProvider({ fileSystem, secretStore, fetch: dependencies.fetch }),
      noteAbsorb,
    });
    this.planNoteAbsorbUseCase = new PlanNoteAbsorbUseCase({
      logger,
      aiGateway,
      storyFeatures,
      noteAbsorb,
    });
    this.applyNoteAbsorbUseCase = new ApplyNoteAbsorbUseCase({
      logger,
      cards: dependencies.cards,
      cardWriter: dependencies.cardWriter,
      noteAbsorb,
    });
    this.synopsisCandidateDesk = new SynopsisCandidateDesk(noteAbsorb);
    this.exportNotesUseCase = new ExportNotesUseCase({
      logger,
      fileSystem,
      storyFeatures,
      outline: dependencies.outline,
    });
  }

  public connectNotion(token: string): Promise<void> {
    return this.secretStore.setNotionToken(token);
  }

  public collect(request: CollectNotesRequest): Promise<CollectNotesResult> {
    return this.collectNotesUseCase.execute(request);
  }

  public estimate(bundle: NoteBundle): NoteAbsorbEstimate {
    return this.planNoteAbsorbUseCase.estimate(bundle);
  }

  public plan(request: PlanNoteAbsorbRequest): Promise<PlanNoteAbsorbResult> {
    return this.planNoteAbsorbUseCase.execute(request);
  }

  public apply(request: ApplyNoteAbsorbRequest): Promise<ApplyNoteAbsorbResult> {
    return this.applyNoteAbsorbUseCase.execute(request);
  }

  public export(request: ExportNotesRequest): Promise<ExportNotesResult> {
    return this.exportNotesUseCase.execute(request);
  }

  public listSynopsisCandidates(workspaceRoot: StoryUri): Promise<readonly NoteSynopsisCandidate[]> {
    return this.synopsisCandidateDesk.list(workspaceRoot);
  }

  public applySynopsisCandidate(
    workspaceRoot: StoryUri,
    location?: string,
  ): Promise<ApplySynopsisCandidateResult> {
    return this.synopsisCandidateDesk.apply(workspaceRoot, location);
  }

  public discardSynopsisCandidates(workspaceRoot: StoryUri, location?: string): Promise<number> {
    return this.synopsisCandidateDesk.discard(workspaceRoot, location);
  }
}
