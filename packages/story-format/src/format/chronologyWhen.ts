import type { BeatTime } from '#format/element/beatTime';
import { spellAgoInDigits } from '#format/format/agoWords';
import { describeTimePoint, readBeatTime } from '#format/format/beatTimeText';
import { minuteRangeOf } from '#format/format/beatTimetable';
import type { ChronologyWhen, StoryAgo } from '#format/format/chronology';

export type ChronologyWhenReading =
  | { readonly ok: true; readonly when: ChronologyWhen }
  | { readonly ok: false; readonly problem: string };

interface AgoUnit {
  readonly key: keyof StoryAgo;
  readonly words: RegExp;
  readonly scale: number;
}

type PointReading =
  | { readonly ok: true; readonly point: Partial<BeatTime> }
  | { readonly ok: false; readonly problem: string };

const agoUnits: readonly AgoUnit[] = [
  { key: 'years', words: /^(년|해)$/, scale: 1 },
  { key: 'months', words: /^(개월|달)$/, scale: 1 },
  { key: 'days', words: /^주$/, scale: 7 },
  { key: 'days', words: /^일$/, scale: 1 },
];

const agoPattern: RegExp = /^((?:\s*\d+\s*(?:년|해|개월|달|주|일))+)\s*전/;
const agoPartPattern: RegExp = /(\d+)\s*(년|해|개월|달|주|일)/g;
const plainDayPattern: RegExp = /^\s*([1-9]\d*)\s*$/;
const numberedDayPattern: RegExp = /(?<!\d)([1-9]\d*)\s*일째/;
const daysPerYear: number = 365;
const daysPerMonth: number = 30;

function addAgo(ago: StoryAgo, count: number, word: string): StoryAgo {
  const unit: AgoUnit | undefined = agoUnits.find(({ words }) => words.test(word));
  if (unit === undefined) {
    return ago;
  }

  return { ...ago, [unit.key]: (ago[unit.key] ?? 0) + count * unit.scale };
}

function readAgo(text: string): { readonly ago: StoryAgo; readonly rest: string } | undefined {
  const spelled: string = spellAgoInDigits(text.trim());
  const match: RegExpExecArray | null = agoPattern.exec(spelled);
  if (match === null) {
    return undefined;
  }

  const ago: StoryAgo = [...(match[1] as string).matchAll(agoPartPattern)].reduce(
    (sum: StoryAgo, part: RegExpExecArray) => addAgo(sum, Number(part[1]), part[2] as string),
    {},
  );
  return { ago, rest: spelled.slice(match[0].length) };
}

function readDay(text: string): { readonly day: number; readonly rest: string } | undefined {
  const plain: RegExpExecArray | null = plainDayPattern.exec(text);
  if (plain !== null) {
    return { day: Number(plain[1]), rest: '' };
  }

  const numbered: RegExpExecArray | null = numberedDayPattern.exec(text);
  return numbered === null ? undefined : { day: Number(numbered[1]), rest: text.replace(numbered[0], ' ') };
}

function readPoint(rest: string): PointReading {
  if (rest.trim().length === 0) {
    return { ok: true, point: {} };
  }

  const time: BeatTime = readBeatTime(rest, { from: 'author' });
  if (time.note !== undefined) {
    return { ok: false, problem: `때로 읽지 못한 말이 있습니다: ${time.note} (계절이나 덧말은 사건의 글에 적어 주세요)` };
  }

  return { ok: true, point: time };
}

function pointOf(point: Partial<BeatTime>): Pick<ChronologyWhen, 'clock' | 'part' | 'until'> {
  return {
    ...(point.clock === undefined ? {} : { clock: point.clock }),
    ...(point.part === undefined ? {} : { part: point.part }),
    ...(point.until === undefined ? {} : { until: point.until }),
  };
}

export function readChronologyWhen(text: string): ChronologyWhenReading {
  const ago: { readonly ago: StoryAgo; readonly rest: string } | undefined = readAgo(text);
  const day: { readonly day: number; readonly rest: string } | undefined =
    ago === undefined ? readDay(text) : undefined;
  if (ago === undefined && day === undefined) {
    return { ok: false, problem: `몇째 날인지(«3일째») 또는 얼마나 전인지(«7년 전», «6달 전», «반년 전», «사흘 전») 적어 주세요: ${text}` };
  }

  const reading: PointReading = readPoint(ago?.rest ?? day?.rest ?? '');
  if (!reading.ok) {
    return { ok: false, problem: reading.problem };
  }

  return {
    ok: true,
    when: {
      ...(day === undefined ? {} : { day: day.day }),
      ...(ago === undefined ? {} : { before: ago.ago }),
      ...pointOf(reading.point),
    },
  };
}

export function describeStoryAgo(ago: StoryAgo): string {
  const parts: readonly string[] = [
    ago.years === undefined ? '' : `${ago.years}년`,
    ago.months === undefined ? '' : `${ago.months}개월`,
    ago.days === undefined ? '' : `${ago.days}일`,
  ].filter((part) => part.length > 0);
  return `${parts.join(' ')} 전`;
}

function addDays(date: string, days: number): string {
  const moved: Date = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function describeChronologyDay(
  place: { readonly day?: number; readonly before?: StoryAgo },
  date?: string,
): string {
  if (place.before !== undefined) {
    return describeStoryAgo(place.before);
  }

  const day: number = place.day ?? 1;
  return date === undefined ? `${day}일째` : `${addDays(date, day - 1)} (${day}일째)`;
}

export function describeChronologyPoint(when: ChronologyWhen): string {
  const start: string | undefined = when.clock ?? when.part;
  const startText: string = start === undefined ? '' : describeTimePoint(start);
  return when.until === undefined
    ? startText
    : `${startText}${startText.length > 0 ? '부터 ' : ''}${describeTimePoint(when.until)}까지`;
}

export function describeChronologyWhen(when: ChronologyWhen, date?: string): string {
  return [describeChronologyDay(when, date), describeChronologyPoint(when)].filter((part) => part.length > 0).join(' ');
}

function approximateDaysAgo(ago: StoryAgo): number {
  return (ago.years ?? 0) * daysPerYear + (ago.months ?? 0) * daysPerMonth + (ago.days ?? 0);
}

export function chronologyDayIndex(place: { readonly day?: number; readonly before?: StoryAgo }): number {
  return place.before === undefined ? (place.day ?? 1) : 1 - approximateDaysAgo(place.before);
}

export function chronologyMinuteOfDay(when: ChronologyWhen): number | undefined {
  const start: string | undefined = when.clock ?? when.part;
  return start === undefined ? undefined : minuteRangeOf(1, start).earliest;
}
