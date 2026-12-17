import { isDayPart, type BeatAside, type BeatTime } from '#format/element/beatTime';
import { asideWords, dayPartOfClock, describeBeatTime, describeTimePoint } from '#format/format/beatTimeText';
import {
  arrangeTimetable,
  type BeatRelation,
  type MeasuredRelation,
  type TimetableBeat,
  type TimetableRules,
  guessAsideFromNote,
} from '#format/format/beatTimetable';
import type { SceneBeat } from '#format/format/scene';

const minutesPerHour: number = 60;
const minutesPerHalfHour: number = 30;
const roundedToHoursFromMinutes: number = 6 * minutesPerHour;
const toldAsDaysFromMinutes: number = 6 * minutesPerHour;

const dayGapWords: Readonly<Record<number, string>> = { 1: '다음 날', 2: '이틀 뒤', 3: '사흘 뒤' };

const returnWords: Readonly<Record<BeatAside, string>> = {
  past: '회상에서 돌아옴',
  meanwhile: '앞의 흐름으로 돌아옴',
};

const eventBeforeAside: Readonly<Record<BeatAside, string>> = {
  past: '회상 앞 사건',
  meanwhile: '갈라지기 전 사건',
};

const lastTimedEvent: string = '시각이 적힌 앞 사건';

function tellLength(minutes: number): string {
  if (minutes < minutesPerHour) {
    return `${minutes}분`;
  }
  if (minutes >= roundedToHoursFromMinutes) {
    return `${Math.round(minutes / minutesPerHour)}시간쯤`;
  }

  const halfHours: number = Math.round(minutes / minutesPerHalfHour);
  return `${Math.floor(halfHours / 2)}시간${halfHours % 2 === 0 ? '' : ' 반'}쯤`;
}

function tellPoint(point: string, from: BeatTime['from']): string {
  return describeTimePoint(from === 'author' || isDayPart(point) ? point : dayPartOfClock(point));
}

function tellStart({ clock, part, from }: BeatTime): string | undefined {
  const start: string | undefined = clock ?? part;
  return start === undefined ? undefined : tellPoint(start, from);
}

function tellSpan({ time, startMinute, endMinute }: TimetableBeat): string | undefined {
  if (time?.until === undefined) {
    return undefined;
  }

  return startMinute === undefined || endMinute === undefined
    ? `${tellPoint(time.until, time.from)}까지`
    : `${tellLength(endMinute - startMinute)} 동안`;
}

function joinWords(words: readonly (string | undefined)[]): string | undefined {
  const said: ReadonlySet<string> = new Set(words.filter((word) => word !== undefined));
  return said.size === 0 ? undefined : [...said].join(', ');
}

function isFollowing(relation: MeasuredRelation, index: number): boolean {
  return !('after' in relation) || relation.after === index;
}

export function tellOpeningTime(time: BeatTime): string | undefined {
  return time.from === 'author'
    ? describeBeatTime(time)
    : joinWords([
        tellStart(time),
        time.until === undefined ? undefined : `${tellPoint(time.until, time.from)}까지`,
        time.note,
      ]);
}

export interface ToldTimetableBeat extends TimetableBeat {
  readonly told?: string;
}

export class BeatTelling {
  private readonly timetable: readonly TimetableBeat[];

  public constructor(beats: readonly SceneBeat[], rules: TimetableRules) {
    this.timetable = arrangeTimetable(beats, rules);
  }

  public listAsides(): readonly BeatAside[] {
    return [...new Set(this.timetable.flatMap(({ relation }) => (relation.kind === 'aside' ? [relation.aside] : [])))];
  }

  public listToldBeats(): readonly ToldTimetableBeat[] {
    return this.timetable.map((beat, index) => {
      const told: string | undefined = this.tellBeat(index);
      return { ...beat, ...(told === undefined ? {} : { told }) };
    });
  }

  public tellBeat(index: number): string | undefined {
    const beat: TimetableBeat | undefined = this.timetable[index];
    return beat === undefined ? undefined : joinWords([...this.openingWords(index), tellSpan(beat), this.noteOf(index)]);
  }

  public tellPassage(indexes: readonly number[]): string | undefined {
    const [first, ...rest]: readonly number[] = indexes;
    if (first === undefined || rest.length === 0) {
      return first === undefined ? undefined : this.tellBeat(first);
    }

    const start: number | undefined = this.timetable[first]?.startMinute;
    const end: number | undefined = this.timetable[rest.at(-1) as number]?.endMinute;
    const length: string | undefined =
      start === undefined || end === undefined || end <= start ? undefined : `${tellLength(end - start)} 동안`;
    return joinWords([...this.openingWords(first), length, this.noteOf(first)]);
  }

  private openingWords(index: number): readonly (string | undefined)[] {
    const { time, relation } = this.timetable[index] as TimetableBeat;
    switch (relation.kind) {
      case 'first':
        return [this.wordsOfReturn(index), time === undefined ? undefined : tellStart(time)];
      case 'aside':
        return this.asideWords(index, relation, time);
      default:
        return [this.wordsOfReturn(index), ...this.measuredWords(index, relation)];
    }
  }

  private asideWords(
    index: number,
    { aside, inside }: Extract<BeatRelation, { readonly kind: 'aside' }>,
    time: BeatTime | undefined,
  ): readonly (string | undefined)[] {
    const isPast: boolean = aside === 'past';
    if (inside === undefined) {
      return [asideWords[aside], ...(isPast ? [time?.note, time === undefined ? undefined : tellStart(time)] : [])];
    }

    return [isPast ? '회상 속' : undefined, ...this.wordsOf(inside, time, isFollowing(inside, index) ? undefined : lastTimedEvent)];
  }

  private measuredWords(index: number, relation: MeasuredRelation): readonly (string | undefined)[] {
    const time: BeatTime | undefined = this.timetable[index]?.time;
    if (time !== undefined && this.noteOf(index) !== undefined && guessAsideFromNote(time) !== undefined) {
      return [tellStart(time)];
    }

    const aside: BeatAside | undefined = this.asideBefore(index);
    if (aside !== undefined) {
      const isFromBeforeAside: boolean = 'after' in relation && this.hasOnlyAsidesBetween(relation.after, index);
      return isFromBeforeAside || relation.kind === 'jump' ? this.wordsOf(relation, time, eventBeforeAside[aside]) : [];
    }

    return this.wordsOf(relation, time, isFollowing(relation, index) ? undefined : lastTimedEvent);
  }

  private wordsOf(
    relation: MeasuredRelation,
    time: BeatTime | undefined,
    measuredFrom: string | undefined,
  ): readonly (string | undefined)[] {
    const start: string | undefined = time === undefined ? undefined : tellStart(time);
    switch (relation.kind) {
      case 'same':
        return [`${measuredFrom ?? '앞 사건'}과 같은 때`];
      case 'later':
        return [`${measuredFrom === undefined ? '' : `${measuredFrom}에서 `}${tellLength(relation.minutes)} 뒤`];
      case 'jump':
        return [this.gapWords(relation.after, time, relation.minutes), start];
      case 'back':
        return ['앞 사건보다 앞선 때', start];
      case 'unknown':
        return [];
    }
  }

  private gapWords(after: number, time: BeatTime | undefined, minutes: number | undefined): string | undefined {
    const days: number = (time?.day ?? 1) - (this.timetable[after - 1]?.time?.day ?? 1);
    const isToldAsDays: boolean = days > 0 && (minutes === undefined || minutes >= toldAsDaysFromMinutes);
    if (isToldAsDays) {
      return dayGapWords[days] ?? `${days}일 뒤`;
    }

    return minutes === undefined ? undefined : `${tellLength(minutes)} 뒤`;
  }

  private noteOf(index: number): string | undefined {
    const note: string | undefined = this.timetable[index]?.time?.note;
    return note === this.timetable[index - 1]?.time?.note ? undefined : note;
  }

  private wordsOfReturn(index: number): string | undefined {
    const aside: BeatAside | undefined = this.asideBefore(index);
    return aside === undefined ? undefined : returnWords[aside];
  }

  private asideBefore(index: number): BeatAside | undefined {
    const before: BeatRelation | undefined = this.timetable[index - 1]?.relation;
    return before?.kind === 'aside' ? before.aside : undefined;
  }

  private hasOnlyAsidesBetween(after: number, index: number): boolean {
    return this.timetable.slice(after, index).every(({ relation }) => relation.kind === 'aside');
  }
}
