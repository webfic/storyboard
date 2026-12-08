import type { CollectDraft } from '#engine/ai/cardCollectBuilder';
import type { RecommendationSource } from '#engine/ai/cardRecommendationBuilder';
import type {
  BibleSubjectKind,
  CharacterCard,
  CharacterRef,
  ElementKind,
  ElementSlugLookup,
  LocationBackgroundCard,
  NarratorCard,
  Statement,
  StatementSource,
  StoryboardCard,
  StoryUri,
} from '@storyboard/story-model';
import type {
  BundleWarning,
  ElementBundle,
} from '#engine/persistence/bundles/elementBundleRepository';

export type CardBundleKind = 'character' | 'background' | 'narrator';

export interface CardRoster {
  readonly characters: readonly CharacterCard[];
  readonly backgrounds: readonly LocationBackgroundCard[];
  readonly narrators: readonly NarratorCard[];
  readonly bundles: readonly ElementBundle[];
  readonly warnings: readonly BundleWarning[];
  readonly lookup: ElementSlugLookup;
}

export interface PlannedCardChanges {
  readonly statements: readonly Statement[];
  readonly header?: Readonly<Record<string, unknown>>;
}

export interface ICardRepository {
  loadRoster(workspaceRoot: StoryUri, kinds?: readonly ElementKind[]): Promise<CardRoster>;
  findCard(workspaceRoot: StoryUri, slug: string): Promise<StoryboardCard | undefined>;
  findBundleBySlug(workspaceRoot: StoryUri, slug: string): Promise<ElementBundle | undefined>;
  exists(workspaceRoot: StoryUri, kind: CardBundleKind, slug: string): Promise<boolean>;
  planCardChanges(
    workspaceRoot: StoryUri,
    card: StoryboardCard,
    source: StatementSource,
  ): Promise<PlannedCardChanges>;
  writeCards(
    workspaceRoot: StoryUri,
    cards: readonly StoryboardCard[],
    source?: StatementSource,
  ): Promise<StoryUri[]>;
  rewriteBundle(
    workspaceRoot: StoryUri,
    bundle: ElementBundle,
    content: Pick<ElementBundle, 'header' | 'statements'>,
  ): Promise<void>;
  rename(
    workspaceRoot: StoryUri,
    kind: CardBundleKind,
    fromSlug: string,
    toSlug: string,
  ): Promise<StoryUri>;
  remove(workspaceRoot: StoryUri, kind: CardBundleKind, slug: string): Promise<void>;
}

export interface ICardCollectRepository {
  loadCharacterRoster(workspaceRoot: StoryUri): Promise<readonly CharacterRef[]>;
  loadDrafts(workspaceRoot: StoryUri): Promise<readonly CollectDraft[]>;
}

export interface ICardWriterRepository {
  exists(workspaceRoot: StoryUri, cardType: StoryboardCard['type'], id: string): Promise<boolean>;
  write(workspaceRoot: StoryUri, card: StoryboardCard): Promise<StoryUri>;
  writeAll(workspaceRoot: StoryUri, cards: readonly StoryboardCard[]): Promise<readonly StoryUri[]>;
}

export interface ICardRecommendationRepository {
  load(workspaceRoot: StoryUri, category: BibleSubjectKind): Promise<CardRecommendationInput>;
}

export type CardRecommendationInput = {
  readonly existingNames: readonly string[];
  readonly sources: readonly RecommendationSource[];
};
