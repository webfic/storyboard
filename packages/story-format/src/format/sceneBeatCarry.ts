import type { BeatTime, OffscreenEntry, SceneAnchor } from '#format/element/beatTime';
import { describeBeatTime } from '#format/format/beatTimeText';
import { minuteRangeOf } from '#format/format/beatTimetable';
import type { SceneBeat, SceneBeatDetail } from '#format/format/scene';

export interface UnplacedAuthorValue {
  readonly beat: number;
  readonly text: string;
  readonly time?: string;
  readonly offscreen: readonly string[];
}

export type AuthorValueCarry =
  | { readonly ok: true; readonly beats: SceneBeat[] }
  | { readonly ok: false; readonly unplaced: readonly UnplacedAuthorValue[] };

interface AuthorValues {
  readonly beat: number;
  readonly text: string;
  readonly at?: BeatTime;
  readonly time?: BeatTime;
  readonly entries: readonly OffscreenEntry[];
}

function detailOf(beat: SceneBeat): SceneBeatDetail {
  return typeof beat === 'string' ? { text: beat } : beat;
}

function authorValuesOf(beats: readonly SceneBeat[]): AuthorValues[] {
  return beats.flatMap((beat, index): AuthorValues[] => {
    const { text, time, offscreen } = detailOf(beat);
    const entries: readonly OffscreenEntry[] = (offscreen ?? []).filter(({ from }) => from === 'author');
    const authorTime: BeatTime | undefined = time?.from === 'author' ? time : undefined;
    return authorTime === undefined && entries.length === 0
      ? []
      : [{ beat: index + 1, text, ...(time === undefined ? {} : { at: time }), ...(authorTime === undefined ? {} : { time: authorTime }), entries }];
  });
}

function startPointOf(time: Pick<BeatTime, 'clock' | 'part'>): string | undefined {
  return time.clock ?? time.part;
}

function overlaps(left: Pick<BeatTime, 'day' | 'clock' | 'part'>, right: Pick<BeatTime, 'day' | 'clock' | 'part'>): boolean {
  const leftPoint: string | undefined = startPointOf(left);
  const rightPoint: string | undefined = startPointOf(right);
  if (leftPoint === undefined || rightPoint === undefined) {
    return false;
  }

  const leftRange: ReturnType<typeof minuteRangeOf> = minuteRangeOf(left.day, leftPoint);
  const rightRange: ReturnType<typeof minuteRangeOf> = minuteRangeOf(right.day, rightPoint);
  return leftRange.earliest <= rightRange.latest && rightRange.earliest <= leftRange.latest;
}

function isSameTime(left: BeatTime, right: BeatTime): boolean {
  return left.day === right.day && startPointOf(left) !== undefined && startPointOf(left) === startPointOf(right);
}

function findPlace(beats: readonly SceneBeatDetail[], values: AuthorValues, from: number): number {
  const { at } = values;
  if (at === undefined) {
    return -1;
  }

  const timed: readonly { readonly index: number; readonly time: BeatTime }[] = beats.flatMap(({ time }, index) =>
    index >= from && time !== undefined && overlaps(time, at) ? [{ index, time }] : [],
  );
  const distance: (index: number) => number = (index: number): number => Math.abs(index - (values.beat - 1));
  const exact: number | undefined = timed.find(({ time }) => isSameTime(time, at))?.index;
  const nearest: number | undefined = [...timed].sort((left, right) => distance(left.index) - distance(right.index))[0]?.index;
  return exact ?? nearest ?? -1;
}

function withAuthorValues(beat: SceneBeatDetail, values: AuthorValues): SceneBeatDetail {
  const keptEntries: readonly OffscreenEntry[] = (beat.offscreen ?? []).filter(
    ({ who }) => !values.entries.some((entry) => entry.who === who),
  );
  const entries: readonly OffscreenEntry[] = [...keptEntries, ...values.entries];
  return {
    ...beat,
    ...(values.time === undefined ? {} : { time: values.time }),
    ...(entries.length === 0 ? {} : { offscreen: entries }),
  };
}

function describeUnplaced(values: AuthorValues): UnplacedAuthorValue {
  return {
    beat: values.beat,
    text: values.text,
    ...(values.time === undefined ? {} : { time: describeBeatTime(values.time) }),
    offscreen: values.entries.map(({ who, doing }) => `${who}: ${doing}`),
  };
}

export function carryAuthorBeatValues(previous: readonly SceneBeat[], fresh: readonly SceneBeat[]): AuthorValueCarry {
  const beats: SceneBeatDetail[] = fresh.map(detailOf);
  const unplaced: UnplacedAuthorValue[] = [];
  let cursor: number = 0;

  for (const values of authorValuesOf(previous)) {
    const place: number = findPlace(beats, values, cursor);
    const target: SceneBeatDetail | undefined = beats[place];
    if (target === undefined) {
      unplaced.push(describeUnplaced(values));
      continue;
    }

    beats[place] = withAuthorValues(target, values);
    cursor = values.time === undefined ? place : place + 1;
  }

  return unplaced.length > 0 ? { ok: false, unplaced } : { ok: true, beats: beats.map(simplify) };
}

export function hasAuthorBeatValues(beats: readonly SceneBeat[]): boolean {
  return authorValuesOf(beats).length > 0;
}

function simplify(beat: SceneBeatDetail): SceneBeat {
  return Object.keys(beat).length === 1 ? beat.text : beat;
}

function needsStart(beat: SceneBeatDetail, start: SceneAnchor): boolean {
  return beat.time?.from !== 'author' && (beat.time === undefined || !overlaps(beat.time, start));
}

function isStartTime(time: BeatTime | undefined, start: SceneAnchor): boolean {
  return (
    time?.from === 'author' &&
    time.until === undefined &&
    time.day === start.day &&
    time.clock === start.clock &&
    (start.clock !== undefined || time.part === start.part)
  );
}

function withoutTime(beat: SceneBeatDetail): SceneBeat {
  return simplify({
    text: beat.text,
    ...(beat.cast === undefined ? {} : { cast: beat.cast }),
    ...(beat.place === undefined ? {} : { place: beat.place }),
    ...(beat.aside === undefined ? {} : { aside: beat.aside }),
    ...(beat.offscreen === undefined ? {} : { offscreen: beat.offscreen }),
    ...(beat.break === undefined ? {} : { break: beat.break }),
  });
}

export function removeSceneStart(beats: readonly SceneBeat[], start: SceneAnchor): SceneBeat[] | undefined {
  const details: readonly SceneBeatDetail[] = beats.map(detailOf);
  const first: number = details.findIndex((beat) => beat.aside === undefined);
  const firstBeat: SceneBeatDetail | undefined = details[first];
  if (firstBeat === undefined || !isStartTime(firstBeat.time, start)) {
    return undefined;
  }

  return beats.map((beat, index): SceneBeat => (index === first ? withoutTime(firstBeat) : beat));
}

export function placeSceneStart(beats: readonly SceneBeat[], start: SceneAnchor | undefined): SceneBeat[] {
  const details: readonly SceneBeatDetail[] = beats.map(detailOf);
  const first: number = details.findIndex((beat) => beat.aside === undefined);
  const firstBeat: SceneBeatDetail | undefined = details[first];
  if (start === undefined || firstBeat === undefined || !needsStart(firstBeat, start)) {
    return [...beats];
  }

  const time: BeatTime = {
    day: 1,
    ...(start.clock === undefined ? {} : { clock: start.clock }),
    ...(start.clock === undefined && start.part !== undefined ? { part: start.part } : {}),
    from: 'author',
  };
  return beats.map((beat, index): SceneBeat => (index === first ? { ...firstBeat, time } : beat));
}
