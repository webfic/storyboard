import {
  type CollectCardProposalsRequest,
  CollectCardProposalsUseCase,
} from '#cards/useCases/collectCardProposalsUseCase';
import {
  CreateCardUseCase,
  type CreateCardRequest,
  type CreateCardResult,
} from '#cards/useCases/createCardUseCase';
import {
  type RecommendCardsRequest,
  type RecommendCardsResult,
  RecommendCardsUseCase,
} from '#cards/useCases/recommendCardsUseCase';
import {
  type RenameCardRequest,
  type RenameCardResult,
  RenameCardUseCase,
} from '#cards/useCases/renameCardUseCase';
import type { CardStores } from '#cards/cardsModule';
import type { ICardReferenceHolder } from '#cards/ports/cardReferenceHolder';
import type { IStudioProposalApplier } from '#cards/ports/studioProposalApplier';
import type { CardCollectRepository } from '#cards/stores/cardCollectRepository';
import type { WorkspaceCards } from '#cards/stores/workspaceCards';
import {
  type SetCardStatementRequest,
  type SetCardStatementResult,
  SetCardStatementUseCase,
} from '#cards/useCases/setCardStatementUseCase';
import {
  type UnsetCardStatementRequest,
  type UnsetCardStatementResult,
  UnsetCardStatementUseCase,
} from '#cards/useCases/unsetCardStatementUseCase';
import {
  type RemoveCardRequest,
  type RemoveCardResult,
  RemoveCardUseCase,
} from '#cards/useCases/removeCardUseCase';
import {
  CardPendingChangesDesk,
  type CardPendingResult,
  type CardPendingApplyReport,
  type PendingCardChanges,
  type PendingCardSummary,
  type CardSessionSummary,
} from '#cards/useCases/cardPendingChanges';
import type { AiGateway } from '@storyboard/story-ai';
import type { BundleReading } from '@storyboard/story-bundles';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { IWorkspaceStores, WorkspaceCaches } from '@storyboard/story-cache';
import { BackgroundFactConflictStore } from '#cards/stores/backgroundFactConflictStore';
import { BundleFileError, backgroundCardPath, buildCardView, characterCardPath, type CreateNarratorCardResult, type ElementBundle, getElementDisplayName, groupStatementsBySection, type CardPendingChangeView, type CardView, type CardViewLookup, type ElementKind, type BackgroundFactConflict, type CardCollectProposal, type IBackgroundFactConflictStore, type ICardRecommendationRepository, type ICardSidebarRepository, type INarratorCardRepository, type NarratorCard, type RemoveNarratorCardResult, type SidebarCardSummary, type StoryboardCard, type StoryUri, type BibleSubjectKind, type CharacterCard, type CharacterRef, type RelationListCharacter } from '@storyboard/story-model';

export interface CardReading {
  readonly category: BibleSubjectKind;
  readonly uri: StoryUri;
  readonly card: StoryboardCard;
}

export type CardViewReading =
  | {
      readonly ok: true;
      readonly view: CardView;
      readonly bundlePath: string;
      readonly warnings: readonly string[];
    }
  | { readonly ok: false; readonly message: string };

export interface BackgroundFactConflictReport {
  readonly cardId: string;
  readonly name: string;
  readonly conflicts: readonly BackgroundFactConflict[];
}

export interface CardManagerDependencies {
  readonly stores: CardStores;
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly workspaceStores: IWorkspaceStores;
  readonly referenceHolders: readonly ICardReferenceHolder[];
  readonly studioProposals: IStudioProposalApplier;
  readonly recommendations: ICardRecommendationRepository;
}

export interface CardManagerParts {
  readonly createCardUseCase: CreateCardUseCase;
  readonly recommendCardsUseCase: RecommendCardsUseCase;
  readonly renameCardUseCase: RenameCardUseCase;
  readonly collectCardProposalsUseCase: CollectCardProposalsUseCase;
  readonly cardSidebarRepository: ICardSidebarRepository;
  readonly narratorCardRepository: INarratorCardRepository;
  readonly cardCollectRepository: CardCollectRepository;
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly setCardStatementUseCase: SetCardStatementUseCase;
  readonly unsetCardStatementUseCase: UnsetCardStatementUseCase;
  readonly removeCardUseCase: RemoveCardUseCase;
  readonly cardPendingChanges: CardPendingChangesDesk;
}

export class CardManager {
  public readonly sidebar: ICardSidebarRepository;
  private readonly deps: CardManagerParts;

  public constructor(dependencies: CardManagerDependencies) {
    this.deps = this.buildParts(dependencies);
    this.sidebar = this.deps.cardSidebarRepository;
  }

  public get creator(): CreateCardUseCase {
    return this.deps.createCardUseCase;
  }

  public list(workspaceRoot: StoryUri, category: BibleSubjectKind): Promise<SidebarCardSummary[]> {
    return this.sidebar.list(workspaceRoot, category);
  }

  public async read(workspaceRoot: StoryUri, id: string): Promise<CardReading | undefined> {
    const card: StoryboardCard | undefined = await this.deps.cards.findCard(workspaceRoot, id);
    if (card === undefined) {
      return undefined;
    }

    const category: CardReading['category'] = card.type === 'character' ? 'character' : 'background';
    const uri: StoryUri =
      category === 'character'
        ? characterCardPath(workspaceRoot, id)
        : backgroundCardPath(workspaceRoot, id);
    return { category, uri, card };
  }

  public async listBackgroundFactConflicts(
    workspaceRoot: StoryUri,
  ): Promise<BackgroundFactConflictReport[]> {
    const store: IBackgroundFactConflictStore = new BackgroundFactConflictStore(
      this.deps.caches,
      workspaceRoot,
    );
    const reports: BackgroundFactConflictReport[] = [];

    for (const summary of await this.list(workspaceRoot, 'background')) {
      const reading: CardReading | undefined = await this.read(workspaceRoot, summary.id);
      if (reading === undefined || reading.card.type === 'character') {
        continue;
      }

      const conflicts: readonly BackgroundFactConflict[] = (await store.load(reading.card)) ?? [];
      if (conflicts.length > 0) {
        reports.push({ cardId: reading.card.id, name: reading.card.name, conflicts });
      }
    }

    return reports;
  }

  public loadCharacterRoster(workspaceRoot: StoryUri): Promise<readonly CharacterRef[]> {
    return this.deps.cardCollectRepository.loadCharacterRoster(workspaceRoot);
  }

  public listRelationCharacters(workspaceRoot: StoryUri): Promise<RelationListCharacter[]> {
    return this.deps.cardCollectRepository.listRelationCharacters(workspaceRoot);
  }

  public async listCharacters(workspaceRoot: StoryUri): Promise<readonly CharacterCard[]> {
    return (await this.deps.cards.loadRoster(workspaceRoot)).characters;
  }

  public listNarrators(workspaceRoot: StoryUri): Promise<ReadonlyMap<string, NarratorCard>> {
    return this.deps.narratorCardRepository.list(workspaceRoot);
  }

  public createNarrator(
    workspaceRoot: StoryUri,
    card: NarratorCard,
  ): Promise<CreateNarratorCardResult> {
    return this.deps.narratorCardRepository.create(workspaceRoot, card);
  }

  public removeNarrator(workspaceRoot: StoryUri, id: string): Promise<RemoveNarratorCardResult> {
    return this.deps.narratorCardRepository.remove(workspaceRoot, id);
  }

  public create(request: CreateCardRequest): Promise<CreateCardResult> {
    return this.deps.createCardUseCase.execute(request);
  }

  public setStatement(request: SetCardStatementRequest): Promise<SetCardStatementResult> {
    return this.deps.setCardStatementUseCase.execute(request);
  }

  public unsetStatement(request: UnsetCardStatementRequest): Promise<UnsetCardStatementResult> {
    return this.deps.unsetCardStatementUseCase.execute(request);
  }

  public remove(request: RemoveCardRequest): Promise<RemoveCardResult> {
    return this.deps.removeCardUseCase.execute(request);
  }

  public readBundle(workspaceRoot: StoryUri, slug: string): Promise<ElementBundle | undefined> {
    return this.deps.cards.findBundleBySlug(workspaceRoot, slug);
  }

  public async readView(
    workspaceRoot: StoryUri,
    kind: ElementKind,
    directoryName: string,
  ): Promise<CardViewReading> {
    let reading: BundleReading;
    try {
      reading = await this.deps.cards.readBundleAt(workspaceRoot, kind, directoryName);
    } catch (error) {
      if (error instanceof BundleFileError) {
        return { ok: false, message: error.message };
      }
      throw error;
    }

    return {
      ok: true,
      view: buildCardView(reading.bundle, await this.loadNameLookup(workspaceRoot)),
      bundlePath: reading.bundle.path,
      warnings: reading.warnings.map((warning) => warning.message),
    };
  }

  public async readPendingView(
    workspaceRoot: StoryUri,
    slug: string,
  ): Promise<CardPendingResult<readonly CardPendingChangeView[]>> {
    const pending: CardPendingResult<PendingCardChanges> = await this.listPending(
      workspaceRoot,
      slug,
    );
    const bundle: ElementBundle | undefined = await this.readBundle(workspaceRoot, slug);
    if (!pending.ok || bundle === undefined) {
      return pending.ok ? { ok: false, kind: 'missing', message: `카드를 찾을 수 없습니다: ${slug}` } : pending;
    }

    const lookup: CardViewLookup = await this.loadNameLookup(workspaceRoot);
    return {
      ok: true,
      report: pending.report.changes.map((change) => ({
        origin: change.origin,
        summary: change.summary,
        sections: groupStatementsBySection(bundle.header.kind, change.statements, lookup).filter(
          (section) => section.lines.length > 0,
        ),
      })),
    };
  }

  private async loadNameLookup(workspaceRoot: StoryUri): Promise<CardViewLookup> {
    const namesById: ReadonlyMap<string, string> = new Map(
      (await this.deps.cards.loadRoster(workspaceRoot)).bundles.map((bundle) => [
        bundle.header.id,
        getElementDisplayName(bundle.header),
      ]),
    );

    return { nameOf: (elementId) => namesById.get(elementId) };
  }

  public async slugOfElement(workspaceRoot: StoryUri, elementId: string): Promise<string | undefined> {
    return (await this.deps.cards.loadRoster(workspaceRoot)).lookup.slugOf(elementId);
  }

  public listHistory(
    workspaceRoot: StoryUri,
    slug: string,
  ): Promise<CardPendingResult<readonly CardSessionSummary[]>> {
    return this.deps.cardPendingChanges.listHistory(workspaceRoot, slug);
  }

  public listPendingCards(workspaceRoot: StoryUri): Promise<readonly PendingCardSummary[]> {
    return this.deps.cardPendingChanges.listCards(workspaceRoot);
  }

  public listPending(
    workspaceRoot: StoryUri,
    slug: string,
  ): Promise<CardPendingResult<PendingCardChanges>> {
    return this.deps.cardPendingChanges.list(workspaceRoot, slug);
  }

  public applyPending(
    workspaceRoot: StoryUri,
    slug: string,
  ): Promise<CardPendingResult<CardPendingApplyReport>> {
    return this.deps.cardPendingChanges.apply(workspaceRoot, slug);
  }

  public discardPending(
    workspaceRoot: StoryUri,
    slug: string,
  ): Promise<CardPendingResult<{ readonly discarded: number }>> {
    return this.deps.cardPendingChanges.discard(workspaceRoot, slug);
  }

  public rename(request: RenameCardRequest): Promise<RenameCardResult> {
    return this.deps.renameCardUseCase.execute(request);
  }

  public recommend(request: RecommendCardsRequest): Promise<RecommendCardsResult> {
    return this.deps.recommendCardsUseCase.execute(request);
  }

  public collectProposals(request: CollectCardProposalsRequest): Promise<CardCollectProposal[]> {
    return this.deps.collectCardProposalsUseCase.execute(request);
  }

  private buildParts(dependencies: CardManagerDependencies): CardManagerParts {
    const { stores, fileSystem, caches, logger, aiGateway, workspaceStores } = dependencies;
    const cards: WorkspaceCards = stores.bundles;

    return {
      createCardUseCase: new CreateCardUseCase({ cardWriter: stores.writer }),
      recommendCardsUseCase: new RecommendCardsUseCase({
        logger,
        aiGateway,
        cardRecommendations: dependencies.recommendations,
      }),
      renameCardUseCase: new RenameCardUseCase({ logger, cards }),
      collectCardProposalsUseCase: new CollectCardProposalsUseCase({
        aiGateway,
        cardCollect: stores.collect,
      }),
      cardSidebarRepository: stores.sidebar,
      narratorCardRepository: stores.narrators,
      cardCollectRepository: stores.collect,
      fileSystem,
      caches,
      cards,
      setCardStatementUseCase: new SetCardStatementUseCase(cards),
      unsetCardStatementUseCase: new UnsetCardStatementUseCase(cards),
      removeCardUseCase: new RemoveCardUseCase({
        cards,
        referenceHolders: dependencies.referenceHolders,
        workspaceStores,
      }),
      cardPendingChanges: new CardPendingChangesDesk({
        cards,
        workspaceStores,
        applier: dependencies.studioProposals,
      }),
    };
  }
}
