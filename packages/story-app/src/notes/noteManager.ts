import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { SecretStore } from '@storyboard/story-settings';
import { type NoteAbsorbRepository, type NoteHttpFetch, NoteSourceProvider } from '@storyboard/story-notes';
import type { NoteStores } from '#app/composition/noteStores';
import {
  type ApplyNoteAbsorbRequest,
  type ApplyNoteAbsorbResult,
  ApplyNoteAbsorbUseCase,
} from '#app/notes/applyNoteAbsorbUseCase';
import {
  type CollectNotesRequest,
  type CollectNotesResult,
  CollectNotesUseCase,
} from '#app/notes/collectNotesUseCase';
import {
  type ExportNotesRequest,
  type ExportNotesResult,
  ExportNotesUseCase,
} from '#app/notes/exportNotesUseCase';
import {
  type NoteAbsorbEstimate,
  type PlanNoteAbsorbRequest,
  type PlanNoteAbsorbResult,
  PlanNoteAbsorbUseCase,
} from '#app/notes/planNoteAbsorbUseCase';
import {
  type ApplySynopsisCandidateResult,
  SynopsisCandidateDesk,
} from '#app/notes/synopsisCandidateDesk';
import type {
  ICardWriterRepository,
  IOutlineRepository,
  IStoryFeatureRepository,
  NoteSynopsisCandidate,
} from '@storyboard/story-model';
import type {
  NoteBundle,
} from '@storyboard/story-contracts';
import type {
  StoryUri,
} from '@storyboard/story-format';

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
