import { isElementId } from '#format/element/elementId';
import type { Beat } from '#format/element/scene';
import { minuteRangeOf } from '#format/format/beatTimetable';
import type { ChronologyEvent, ChronologyScene, StoryChronology } from '#format/format/chronology';
import { chronologyDayIndex } from '#format/format/chronologyWhen';
import { castOfScene, type ChronologySceneSketch } from '#format/format/chronologyTable';

export interface ChronologySpot {
  readonly scene?: string;
  readonly beat?: number;
  readonly event?: string;
}

export type ChronologyFinding =
  | { readonly kind: 'unknown-scene'; readonly scene: string; readonly at: ChronologySpot }
  | { readonly kind: 'unknown-character'; readonly who: string; readonly at: ChronologySpot }
  | { readonly kind: 'unknown-place'; readonly place: string; readonly at: ChronologySpot }
  | {
      readonly kind: 'two-places' | 'two-places-in-part';
      readonly who: string;
      readonly day: number;
      readonly places: readonly [string, string];
      readonly at: readonly [ChronologySpot, ChronologySpot];
    }
  | { readonly kind: 'earlier-scene'; readonly scene: string; readonly previous: string }
  | { readonly kind: 'learner-absent'; readonly who: string; readonly scene: string; readonly at: ChronologySpot };

export interface ChronologyCheckInput {
  readonly chronology: StoryChronology;
  readonly scenes: readonly ChronologySceneSketch[];
  readonly characters: ReadonlySet<string>;
  readonly backgrounds: ReadonlySet<string>;
}

interface Whereabouts {
  readonly who: string;
  readonly day: number;
  readonly earliest: number;
  readonly latest: number;
  readonly isExact: boolean;
  readonly place: string;
  readonly at: ChronologySpot;
}

interface Span {
  readonly day: number;
  readonly clock?: string;
  readonly part?: string;
  readonly until?: string;
}

const minutesPerDay: number = 24 * 60;

function spanRange(span: Span): Pick<Whereabouts, 'earliest' | 'latest' | 'isExact'> | undefined {
  const start: string | undefined = span.clock ?? span.part;
  if (start === undefined) {
    return undefined;
  }

  const first: { readonly earliest: number; readonly latest: number } = minuteRangeOf(span.day, start);
  const last: { readonly earliest: number; readonly latest: number } =
    span.until === undefined ? first : minuteRangeOf(span.day, span.until);
  const latest: number = last.latest < first.earliest ? last.latest + minutesPerDay : last.latest;
  return { earliest: first.earliest, latest, isExact: span.clock !== undefined && span.part === undefined };
}

function beatWhereabouts(scene: ChronologySceneSketch, day: number, beat: Beat, index: number): Whereabouts[] {
  const storyDay: number = day + (beat.time?.day ?? 1) - 1;
  const range: Pick<Whereabouts, 'earliest' | 'latest' | 'isExact'> | undefined =
    beat.time === undefined || beat.aside !== undefined ? undefined : spanRange({ ...beat.time, day: storyDay });
  const place: string | undefined = beat.place ?? scene.place;
  if (range === undefined || place === undefined) {
    return [];
  }

  return (beat.cast ?? []).map((who) => ({
    who,
    day: storyDay,
    ...range,
    place,
    at: { scene: scene.id, beat: index + 1 },
  }));
}

function sceneWhereabouts(placement: ChronologyScene, scene: ChronologySceneSketch | undefined): Whereabouts[] {
  const day: number | undefined = placement.day;
  return scene === undefined || day === undefined
    ? []
    : scene.beats.flatMap((beat, index) => beatWhereabouts(scene, day, beat, index));
}

function eventWhereabouts(event: ChronologyEvent): Whereabouts[] {
  const { day } = event.when;
  const range: Pick<Whereabouts, 'earliest' | 'latest' | 'isExact'> | undefined =
    day === undefined ? undefined : spanRange({ ...event.when, day });
  if (range === undefined || day === undefined || event.place === undefined) {
    return [];
  }

  const place: string = event.place;
  return (event.who ?? []).map((who) => ({ who, day, ...range, place, at: { event: event.id } }));
}

function compareWhereabouts(left: Whereabouts, right: Whereabouts): ChronologyFinding | undefined {
  const isSameCharacter: boolean = left.who === right.who && left.day === right.day;
  const doOverlap: boolean = left.earliest <= right.latest && right.earliest <= left.latest;
  if (!isSameCharacter || !doOverlap || left.place === right.place) {
    return undefined;
  }

  return {
    kind: left.isExact && right.isExact ? 'two-places' : 'two-places-in-part',
    who: left.who,
    day: left.day,
    places: [left.place, right.place],
    at: [left.at, right.at],
  };
}

function findTwoPlaces(chronology: StoryChronology, scenes: ReadonlyMap<string, ChronologySceneSketch>): ChronologyFinding[] {
  const whereabouts: readonly Whereabouts[] = [
    ...chronology.scenes.flatMap((placement) => sceneWhereabouts(placement, scenes.get(placement.scene))),
    ...chronology.events.flatMap(eventWhereabouts),
  ];

  return whereabouts.flatMap((left, index) =>
    whereabouts
      .slice(index + 1)
      .filter((right) => left.at.scene === undefined || left.at.scene !== right.at.scene)
      .flatMap((right) => compareWhereabouts(left, right) ?? []),
  );
}

function findEarlierScenes(chronology: StoryChronology, scenes: readonly ChronologySceneSketch[]): ChronologyFinding[] {
  const placements: ReadonlyMap<string, ChronologyScene> = new Map(chronology.scenes.map((entry) => [entry.scene, entry]));
  const findings: ChronologyFinding[] = [];
  let previous: { readonly scene: string; readonly dayIndex: number } | undefined;

  for (const scene of scenes) {
    const placement: ChronologyScene | undefined = placements.get(scene.id);
    if (placement === undefined) {
      continue;
    }
    const dayIndex: number = chronologyDayIndex(placement);
    if (placement.aside === undefined && previous !== undefined && dayIndex < previous.dayIndex) {
      findings.push({ kind: 'earlier-scene', scene: scene.id, previous: previous.scene });
    }
    if (placement.aside === undefined) {
      previous = { scene: scene.id, dayIndex };
    }
  }

  return findings;
}

function eventSceneFindings(event: ChronologyEvent, scenes: ReadonlyMap<string, ChronologySceneSketch>): ChronologyFinding[] {
  const at: ChronologySpot = { event: event.id };
  const unknownReveal: ChronologyFinding[] =
    event.reveal === undefined || scenes.has(event.reveal) ? [] : [{ kind: 'unknown-scene', scene: event.reveal, at }];
  const learnings: ChronologyFinding[] = (event.learns ?? []).flatMap(({ who, scene }): ChronologyFinding[] => {
    const learnedIn: ChronologySceneSketch | undefined = scenes.get(scene);
    if (learnedIn === undefined) {
      return [{ kind: 'unknown-scene', scene, at }];
    }
    return castOfScene(learnedIn).includes(who) ? [] : [{ kind: 'learner-absent', who, scene, at }];
  });

  return [...unknownReveal, ...learnings];
}

function eventCardFindings(event: ChronologyEvent, input: ChronologyCheckInput): ChronologyFinding[] {
  const at: ChronologySpot = { event: event.id };
  const people: readonly string[] = [
    ...new Set([...(event.who ?? []), ...(event.knows ?? []), ...(event.learns ?? []).map(({ who }) => who)]),
  ];
  const unknownPlace: boolean =
    event.place !== undefined && isElementId(event.place) && !input.backgrounds.has(event.place);

  return [
    ...people
      .filter((who) => !input.characters.has(who))
      .map((who): ChronologyFinding => ({ kind: 'unknown-character', who, at })),
    ...(unknownPlace ? [{ kind: 'unknown-place', place: event.place as string, at } satisfies ChronologyFinding] : []),
  ];
}

export function findChronologyIssues(input: ChronologyCheckInput): readonly ChronologyFinding[] {
  const scenes: ReadonlyMap<string, ChronologySceneSketch> = new Map(input.scenes.map((scene) => [scene.id, scene]));
  const unknownPlacements: readonly ChronologyFinding[] = input.chronology.scenes
    .filter(({ scene }) => !scenes.has(scene))
    .map(({ scene }) => ({ kind: 'unknown-scene', scene, at: { scene } }));

  return [
    ...unknownPlacements,
    ...input.chronology.events.flatMap((event) => [
      ...eventSceneFindings(event, scenes),
      ...eventCardFindings(event, input),
    ]),
    ...findEarlierScenes(input.chronology, input.scenes),
    ...findTwoPlaces(input.chronology, scenes),
  ];
}

export function isChronologyConflict(finding: ChronologyFinding): boolean {
  return finding.kind !== 'two-places-in-part';
}

