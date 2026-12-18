import type { ElementBundle } from '@storyboard/story-contracts';
import { type ChronologySceneSketch } from '@storyboard/story-chronology';
import { type StoryUri } from '@storyboard/story-format';
import type {
  CardRoster,
  ICardRepository,
  ISceneRepository,
  SceneRoster,
  SceneRosterEntry,
} from '@storyboard/story-model';

export interface ChronologyLookup {
  readonly sketches: readonly ChronologySceneSketch[];
  readonly characters: ReadonlySet<string>;
  readonly backgrounds: ReadonlySet<string>;
  readonly names: ReadonlyMap<string, string>;
  sceneIdOf(reference: string): string | undefined;
  characterIdOf(reference: string): string | undefined;
  placeOf(reference: string): string;
}

export interface ChronologyLookupSources {
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
}

const sceneNumberPattern: RegExp = /^\d+$/;

function sketchOf(entry: SceneRosterEntry): ChronologySceneSketch {
  const { header, beats } = entry.content;
  return {
    id: header.id,
    order: entry.file.order,
    stem: entry.file.stem,
    title: header.title,
    cast: header.cast ?? [],
    ...(header.place === undefined ? {} : { place: header.place }),
    anchors: header.anchors ?? [],
    beats,
  };
}

function isSceneReference(entry: SceneRosterEntry, reference: string): boolean {
  const { file, content } = entry;
  const isNumber: boolean = sceneNumberPattern.test(reference) && Number(reference) === file.order;
  return isNumber || [file.stem, file.slug, content.header.id].includes(reference);
}

function bundleNameOf(bundle: ElementBundle): string {
  return bundle.header.kind === 'scene' ? bundle.header.title : bundle.header.name;
}

function findBundle(bundles: readonly ElementBundle[], kind: ElementBundle['kind'], reference: string): string | undefined {
  return bundles.find(
    (bundle) =>
      bundle.kind === kind && [bundle.header.id, bundle.header.slug, bundleNameOf(bundle)].includes(reference),
  )?.header.id;
}

function idsOfKind(bundles: readonly ElementBundle[], kind: ElementBundle['kind']): ReadonlySet<string> {
  return new Set(bundles.filter((bundle) => bundle.kind === kind).map((bundle) => bundle.header.id));
}

function namesOf(scenes: SceneRoster, cards: CardRoster): ReadonlyMap<string, string> {
  return new Map([
    ...scenes.entries.map((entry): [string, string] => [entry.content.header.id, entry.file.stem]),
    ...cards.bundles.map((bundle): [string, string] => [bundle.header.id, bundleNameOf(bundle)]),
  ]);
}

export async function loadChronologyLookup(
  sources: ChronologyLookupSources,
  workspaceRoot: StoryUri,
): Promise<ChronologyLookup> {
  const scenes: SceneRoster = await sources.scenes.loadRoster(workspaceRoot);
  const cards: CardRoster = await sources.cards.loadRoster(workspaceRoot, ['character', 'background']);

  return {
    sketches: scenes.entries.map(sketchOf),
    characters: idsOfKind(cards.bundles, 'character'),
    backgrounds: idsOfKind(cards.bundles, 'background'),
    names: namesOf(scenes, cards),
    sceneIdOf: (reference) =>
      scenes.entries.find((entry) => isSceneReference(entry, reference))?.content.header.id,
    characterIdOf: (reference) => findBundle(cards.bundles, 'character', reference),
    placeOf: (reference) => findBundle(cards.bundles, 'background', reference) ?? reference,
  };
}
