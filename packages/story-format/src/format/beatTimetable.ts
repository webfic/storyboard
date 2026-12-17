import {
  dayParts,
  isDayPart,
  type BeatAside,
  type BeatTime,
  type DayPart,
  type OffscreenEntry,
} from '#format/element/beatTime';
import { minutesOfClock } from '#format/format/beatTimeText';
import type { SceneBeat, SceneBeatDetail } from '#format/format/scene';

const minutesPerHour: number = 60;
const minutesPerDay: number = 24 * minutesPerHour;

export type MeasuredRelation =
  | { readonly kind: 'unknown' }
  | { readonly kind: 'same'; readonly after: number }
  | { readonly kind: 'later'; readonly after: number; readonly minutes: number }
  | { readonly kind: 'jump'; readonly after: number; readonly minutes?: number }
  | { readonly kind: 'back'; readonly after: number; readonly minutes?: number };

export type BeatRelation =
  | { readonly kind: 'first' }
  | { readonly kind: 'aside'; readonly aside: BeatAside; readonly inside?: MeasuredRelation }
  | MeasuredRelation;

export interface BeatPresence {
  readonly who: string;
  readonly place?: string;
  readonly offscreen?: Omit<OffscreenEntry, 'who' | 'place'> & { readonly sinceBeat: number };
}

export interface TimetableBeat {
  readonly number: number;
  readonly time?: BeatTime;
  readonly startMinute?: number;
  readonly endMinute?: number;
  readonly relation: BeatRelation;
  readonly presences: readonly BeatPresence[];
}

export interface TimetableRules {
  readonly jumpMinutes: number;
}

export type TimetableIssue =
  | { readonly kind: 'back-in-time'; readonly beat: number; readonly after: number; readonly minutes?: number }
  | { readonly kind: 'missing-time'; readonly beat: number }
  | { readonly kind: 'unmarked-aside'; readonly beat: number; readonly aside: BeatAside };

interface MinuteRange {
  readonly earliest: number;
  readonly latest: number;
}

interface TimedBeat {
  readonly number: number;
  readonly time: BeatTime;
}

const hoursOfPart: Readonly<Record<DayPart, readonly [from: number, to: number]>> = {
  dawn: [0, 6],
  morning: [5, 10],
  forenoon: [6, 12],
  noon: [11, 14],
  afternoon: [12, 18],
  evening: [17, 21],
  night: [20, 30],
};

export function minuteRangeOf(day: number, point: string): MinuteRange {
  const dayStart: number = (day - 1) * minutesPerDay;
  if (!isDayPart(point)) {
    const minute: number = dayStart + minutesOfClock(point);
    return { earliest: minute, latest: minute };
  }

  const [from, to]: readonly [number, number] = hoursOfPart[point];
  return { earliest: dayStart + from * minutesPerHour, latest: dayStart + to * minutesPerHour - 1 };
}

function startOf(time: BeatTime): string | undefined {
  return time.clock ?? time.part;
}

function startRangeOf(time: BeatTime): MinuteRange | undefined {
  const start: string | undefined = startOf(time);
  return start === undefined ? undefined : minuteRangeOf(time.day, start);
}

function endRangeOf(time: BeatTime): MinuteRange | undefined {
  if (time.until === undefined) {
    return startRangeOf(time);
  }

  const end: MinuteRange = minuteRangeOf(time.day, time.until);
  const start: MinuteRange | undefined = startRangeOf(time);
  const isOverMidnight: boolean = start !== undefined && end.latest < start.earliest;
  return isOverMidnight
    ? { earliest: end.earliest + minutesPerDay, latest: end.latest + minutesPerDay }
    : end;
}

function exactMinuteOf(range: MinuteRange | undefined): number | undefined {
  return range !== undefined && range.earliest === range.latest ? range.earliest : undefined;
}

function compareDayParts(previous: BeatTime, next: BeatTime): number | undefined {
  const before: string | undefined = previous.until ?? startOf(previous);
  const after: string | undefined = startOf(next);
  if (before === undefined || after === undefined || !isDayPart(before) || !isDayPart(after)) {
    return undefined;
  }

  return (next.day - previous.day) * dayParts.length + dayParts.indexOf(after) - dayParts.indexOf(before);
}

function relateByParts(previous: BeatTime, next: BeatTime, before: MinuteRange, after: MinuteRange): -1 | 0 | 1 {
  const partDistance: number | undefined = compareDayParts(previous, next);
  if (partDistance !== undefined) {
    return Math.sign(partDistance) as -1 | 0 | 1;
  }

  return after.earliest > before.latest ? 1 : after.latest < before.earliest ? -1 : 0;
}

function relateExactly(
  previous: TimedBeat,
  beforeMinute: number,
  afterMinute: number,
  { jumpMinutes }: TimetableRules,
): MeasuredRelation {
  const minutes: number = afterMinute - beforeMinute;
  const start: MinuteRange | undefined = startRangeOf(previous.time);
  const isInsidePreviousSpan: boolean =
    previous.time.until !== undefined && start !== undefined && afterMinute >= start.earliest;

  if (minutes === 0 || (minutes < 0 && isInsidePreviousSpan)) {
    return { kind: 'same', after: previous.number };
  }
  if (minutes < 0) {
    return { kind: 'back', after: previous.number, minutes: -minutes };
  }

  return { kind: minutes >= jumpMinutes ? 'jump' : 'later', after: previous.number, minutes };
}

function relateTimes(previous: TimedBeat, next: BeatTime, rules: TimetableRules): MeasuredRelation {
  const before: MinuteRange | undefined = endRangeOf(previous.time);
  const after: MinuteRange | undefined = startRangeOf(next);
  if (before === undefined || after === undefined) {
    return { kind: 'unknown' };
  }

  const beforeMinute: number | undefined = exactMinuteOf(before);
  const afterMinute: number | undefined = exactMinuteOf(after);
  if (beforeMinute !== undefined && afterMinute !== undefined) {
    return relateExactly(previous, beforeMinute, afterMinute, rules);
  }

  const direction: -1 | 0 | 1 = relateByParts(previous.time, next, before, after);
  if (direction < 0) {
    return { kind: 'back', after: previous.number };
  }

  return direction > 0 || previous.time.until !== undefined
    ? { kind: 'jump', after: previous.number }
    : { kind: 'unknown' };
}

export function measureMinutesBetween(previous: BeatTime, next: BeatTime): number | undefined {
  const before: number | undefined = exactMinuteOf(endRangeOf(previous));
  const after: number | undefined = exactMinuteOf(startRangeOf(next));
  return before === undefined || after === undefined ? undefined : after - before;
}

function detailOf(beat: SceneBeat): SceneBeatDetail {
  return typeof beat === 'string' ? { text: beat } : beat;
}

class PresenceLedger {
  private readonly offscreen: Map<string, BeatPresence> = new Map<string, BeatPresence>();

  public enter(number: number, beat: SceneBeatDetail): readonly BeatPresence[] {
    const present: readonly BeatPresence[] = (beat.cast ?? []).map((who) => ({
      who,
      ...(beat.place === undefined ? {} : { place: beat.place }),
    }));
    for (const { who } of present) {
      this.offscreen.delete(who);
    }
    for (const { who, place, ...entry } of beat.offscreen ?? []) {
      this.offscreen.set(who, {
        who,
        ...(place === undefined ? {} : { place }),
        offscreen: { ...entry, sinceBeat: number },
      });
    }

    return [...present, ...this.offscreen.values()];
  }
}

class TimeLine {
  private previous: TimedBeat | undefined;
  private openAside: { readonly kind: BeatAside; readonly previous?: TimedBeat } | undefined;

  public constructor(private readonly rules: TimetableRules) {}

  public place(number: number, { time, aside }: SceneBeatDetail): BeatRelation {
    const timed: TimedBeat | undefined =
      time === undefined || endRangeOf(time) === undefined ? undefined : { number, time };
    if (aside !== undefined) {
      return this.placeAside(aside, time, timed);
    }

    const relation: BeatRelation =
      time === undefined
        ? { kind: 'unknown' }
        : this.previous === undefined
          ? { kind: 'first' }
          : relateTimes(this.previous, time, this.rules);
    this.openAside = undefined;
    this.previous = timed ?? this.previous;
    return relation;
  }

  private placeAside(aside: BeatAside, time: BeatTime | undefined, timed: TimedBeat | undefined): BeatRelation {
    const isInside: boolean = this.openAside?.kind === aside;
    const before: TimedBeat | undefined = isInside ? this.openAside?.previous : undefined;
    const last: TimedBeat | undefined = timed ?? before;
    this.openAside = { kind: aside, ...(last === undefined ? {} : { previous: last }) };

    return {
      kind: 'aside',
      aside,
      ...(isInside
        ? { inside: before === undefined || time === undefined ? { kind: 'unknown' } : relateTimes(before, time, this.rules) }
        : {}),
    };
  }
}

export function arrangeTimetable(
  beats: readonly SceneBeat[],
  rules: TimetableRules,
): readonly TimetableBeat[] {
  const ledger: PresenceLedger = new PresenceLedger();
  const timeLine: TimeLine = new TimeLine(rules);

  return beats.map((beat, index): TimetableBeat => {
    const detail: SceneBeatDetail = detailOf(beat);
    const number: number = index + 1;
    const relation: BeatRelation = timeLine.place(number, detail);
    const startMinute: number | undefined =
      detail.time === undefined ? undefined : exactMinuteOf(startRangeOf(detail.time));
    const endMinute: number | undefined =
      detail.time === undefined ? undefined : exactMinuteOf(endRangeOf(detail.time));

    return {
      number,
      ...(detail.time === undefined ? {} : { time: detail.time }),
      ...(startMinute === undefined ? {} : { startMinute }),
      ...(endMinute === undefined ? {} : { endMinute }),
      relation,
      presences: ledger.enter(number, detail),
    };
  });
}

const asideNotePatterns: readonly (readonly [BeatAside, RegExp])[] = [
  ['past', /회상|(?:년|해|달|개월|주|주일|일|이틀|사흘|나흘|며칠) ?전/],
  ['meanwhile', /같은 (?:시각|시간|때)|그 시각|한편/],
];

export function guessAsideFromNote({ note }: BeatTime): BeatAside | undefined {
  return note === undefined ? undefined : asideNotePatterns.find(([, pattern]) => pattern.test(note))?.[0];
}

export function findTimetableIssues(timetable: readonly TimetableBeat[]): readonly TimetableIssue[] {
  const isPlaced = ({ time }: TimetableBeat): boolean => time !== undefined && startOf(time) !== undefined;
  const firstPlaced: number = timetable.findIndex(isPlaced);
  const lastPlaced: number = timetable.length - 1 - [...timetable].reverse().findIndex(isPlaced);

  return timetable.flatMap((beat, index): TimetableIssue[] => {
    const guessed: BeatAside | undefined = beat.time === undefined ? undefined : guessAsideFromNote(beat.time);
    if (beat.relation.kind !== 'aside' && guessed !== undefined) {
      return [{ kind: 'unmarked-aside', beat: beat.number, aside: guessed }];
    }

    if (beat.relation.kind === 'back') {
      const { after, minutes } = beat.relation;
      return [{ kind: 'back-in-time', beat: beat.number, after, ...(minutes === undefined ? {} : { minutes }) }];
    }

    const isBetweenPlacedBeats: boolean = firstPlaced >= 0 && index > firstPlaced && index < lastPlaced;
    return isBetweenPlacedBeats && beat.relation.kind !== 'aside' && !isPlaced(beat)
      ? [{ kind: 'missing-time', beat: beat.number }]
      : [];
  });
}
