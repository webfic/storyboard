import type { CharacterCard, LocationBackgroundCard, StoryboardCard } from '#model/format/card';
import type { NarratorCard } from '#model/format/narrator';
import type { ElementBundle, BundleWarning } from '#model/records/elementBundle';
import type { ElementSlugLookup } from '#model/domain/cardProjection';
import type { Statement, StatementSource } from '#model/element/statement';
import type { StoryUri } from '#model/format/storyUri';
import type { ElementKind } from '#model/element/elementKind';
import type { BibleSubjectKind } from '#model/format/bible';
import type { ElementMemory } from '#model/format/bundleFiles';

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
  readMemory(
    workspaceRoot: StoryUri,
    kind: CardBundleKind,
    slug: string,
    threadId: string,
  ): Promise<ElementMemory>;
  writeMemory(
    workspaceRoot: StoryUri,
    kind: CardBundleKind,
    slug: string,
    threadId: string,
    memory: ElementMemory,
  ): Promise<void>;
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

export interface RecommendationSource {
  readonly sceneStem: string;
  readonly text: string;
}
