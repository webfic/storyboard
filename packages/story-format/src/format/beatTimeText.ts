import type { BeatAside, BeatTime, DayPart, ValueOrigin } from '#format/element/beatTime';
import { isDayPart } from '#format/element/beatTime';

const minutesPerHour: number = 60;
const hoursPerDay: number = 24;
const hoursOnClockFace: number = 12;
const halfPastMinutes: number = 30;
const eveningStartHour: number = 18;
const morningStartHour: number = 6;

export const dayPartLabels: Readonly<Record<DayPart, string>> = {
  dawn: '새벽',
  morning: '아침',
  forenoon: '오전',
  noon: '낮',
  afternoon: '오후',
  evening: '저녁',
  night: '밤',
};

interface SpokenPart {
  readonly untilHour: number;
  readonly part: DayPart;
}

const spokenParts: readonly SpokenPart[] = [
  { untilHour: 1, part: 'night' },
  { untilHour: 6, part: 'dawn' },
  { untilHour: 9, part: 'morning' },
  { untilHour: 12, part: 'forenoon' },
  { untilHour: 13, part: 'noon' },
  { untilHour: 20, part: 'afternoon' },
  { untilHour: 21, part: 'evening' },
];

interface DayPartWord {
  readonly word: string;
  readonly part: DayPart;
  readonly fixedHour?: number;
}

const dayPartWords: readonly DayPartWord[] = [
  { word: '새벽', part: 'dawn' },
  { word: '아침', part: 'morning' },
  { word: '오전', part: 'forenoon' },
  { word: '점심', part: 'noon' },
  { word: '정오', part: 'noon', fixedHour: 12 },
  { word: '한낮', part: 'noon' },
  { word: '낮', part: 'noon' },
  { word: '오후', part: 'afternoon' },
  { word: '방과 후', part: 'afternoon' },
  { word: '하교', part: 'afternoon' },
  { word: '해 질 녘', part: 'evening' },
  { word: '해질녘', part: 'evening' },
  { word: '노을', part: 'evening' },
  { word: '저녁', part: 'evening' },
  { word: '자정', part: 'night', fixedHour: 0 },
  { word: '심야', part: 'night' },
  { word: '밤', part: 'night' },
];

const firstHourOfPart: Readonly<Record<DayPart, number>> = {
  dawn: 0,
  morning: 1,
  forenoon: 0,
  noon: 11,
  afternoon: 12,
  evening: 12,
  night: 17,
};

const nativeHours: Readonly<Record<string, number>> = {
  한: 1,
  두: 2,
  세: 3,
  네: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
  열: 10,
  열한: 11,
  열두: 12,
};

const clockPattern: RegExp =
  /(?<![\d가-힣])(?:(?<colonHour>\d{1,2}):(?<colonMinute>\d{2})|(?<hour>\d{1,2}|열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\s*시(?!간|절|작)(?:\s*(?<half>반)|\s*(?<minute>\d{1,2})\s*분)?)/;

interface DayChange {
  readonly pattern: RegExp;
  readonly countDays: (match: RegExpExecArray) => number;
  readonly isVague: boolean;
}

const daysInWeek: number = 7;
const daysAssumedForAFew: number = 3;

const dayChanges: readonly DayChange[] = [
  { pattern: /다음\s*날|이튿날/, countDays: () => 1, isVague: false },
  { pattern: /(\d+)\s*일\s*(?:뒤|후)/, countDays: (match) => Number(match[1]), isVague: false },
  { pattern: /이틀\s*(?:뒤|후)/, countDays: () => 2, isVague: false },
  { pattern: /사흘\s*(?:뒤|후)/, countDays: () => 3, isVague: false },
  { pattern: /일주일\s*(?:뒤|후)/, countDays: () => daysInWeek, isVague: false },
  { pattern: /다음\s*주/, countDays: () => daysInWeek, isVague: true },
  { pattern: /며칠\s*(?:뒤|후)/, countDays: () => daysAssumedForAFew, isVague: true },
];

const numberedDayPattern: RegExp = /(?<!\d)([1-9]\d*)\s*일째/;
const spanStartPattern: RegExp = /부터|~|–/;
const spanEndPattern: RegExp = /까지/;
const approximateWords: RegExp = /쯤|무렵|즈음|경(?=$|\s)/g;
const particlesAroundAPoint: RegExp = /^(?:에|의|에는)$/;

interface ReadPoint {
  readonly clock?: string;
  readonly part?: DayPart;
  readonly isNightWord: boolean;
  readonly rest: string;
}

interface DayChangeFound {
  readonly days: number;
  readonly day?: number;
  readonly rest: string;
}

export interface ReadBeatTimeContext {
  readonly previous?: BeatTime;
  readonly from: ValueOrigin;
}

function formatClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function minutesOfClock(clock: string): number {
  const [hour, minute]: string[] = clock.split(':');
  return Number(hour) * minutesPerHour + Number(minute);
}

function hourOfDay(hour: number, part: DayPart | undefined): number {
  if (part === undefined || hour > hoursOnClockFace) {
    return hour % hoursPerDay;
  }

  const firstHour: number = firstHourOfPart[part];
  const hoursIntoPart: number = (hour - firstHour + 2 * hoursOnClockFace) % hoursOnClockFace;
  return (firstHour + hoursIntoPart) % hoursPerDay;
}

function findDayPartWord(text: string): DayPartWord | undefined {
  return dayPartWords
    .map((entry) => ({ entry, at: text.lastIndexOf(entry.word) }))
    .filter(({ at }) => at >= 0)
    .sort((left, right) => right.at - left.at || right.entry.word.length - left.entry.word.length)[0]?.entry;
}

function readClock(text: string, part: DayPart | undefined): { readonly clock: string; readonly matched: string } | undefined {
  const match: RegExpExecArray | null = clockPattern.exec(text);
  const groups: Readonly<Record<string, string | undefined>> | undefined = match?.groups;
  if (match === null || groups === undefined) {
    return undefined;
  }

  const hourText: string = groups['colonHour'] ?? groups['hour'] ?? '';
  const hour: number = nativeHours[hourText] ?? Number(hourText);
  const minute: number =
    groups['half'] === undefined ? Number(groups['minute'] ?? groups['colonMinute'] ?? 0) : halfPastMinutes;
  const isOnTheClock: boolean = hour <= hoursPerDay && minute < minutesPerHour;
  return isOnTheClock ? { clock: formatClock(hourOfDay(hour, part), minute), matched: match[0] } : undefined;
}

function cleanRest(text: string): string {
  const approximate: string = text.search(approximateWords) >= 0 ? '무렵' : '';
  const words: string[] = text
    .replace(approximateWords, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !particlesAroundAPoint.test(word));
  return [...words, approximate].filter((word) => word.length > 0).join(' ');
}

function readPoint(text: string): ReadPoint | undefined {
  const word: DayPartWord | undefined = findDayPartWord(text);
  const clock: ReturnType<typeof readClock> = readClock(text, word?.part);
  if (word === undefined && clock === undefined) {
    return undefined;
  }

  const isPlainWord: boolean = word !== undefined && dayPartLabels[word.part] === word.word;
  const isCoveredWord: boolean = isPlainWord || word?.fixedHour !== undefined;
  const withoutClock: string = clock === undefined ? text : text.replace(clock.matched, ' ');
  const rest: string = word !== undefined && isCoveredWord ? withoutClock.replace(word.word, ' ') : withoutClock;
  const fixedClock: string | undefined = word?.fixedHour === undefined ? undefined : formatClock(word.fixedHour, 0);
  const clockValue: string | undefined = clock?.clock ?? fixedClock;

  return {
    ...(clockValue === undefined ? { part: word?.part } : { clock: clockValue }),
    isNightWord: word?.part === 'night',
    rest: cleanRest(rest),
  };
}

function takeDayChange(text: string): DayChangeFound {
  const numbered: RegExpExecArray | null = numberedDayPattern.exec(text);
  if (numbered !== null) {
    return { days: 0, day: Number(numbered[1]), rest: text.replace(numbered[0], ' ') };
  }

  for (const { pattern, countDays, isVague } of dayChanges) {
    const match: RegExpExecArray | null = pattern.exec(text);
    if (match !== null) {
      return { days: countDays(match), rest: isVague ? text : text.replace(match[0], ' ') };
    }
  }

  return { days: 0, rest: text };
}

function lastHourOf(time: BeatTime): number | undefined {
  const last: string | undefined = time.until ?? time.clock ?? time.part;
  if (last === undefined) {
    return undefined;
  }

  return isDayPart(last) ? firstNaturalHour[last] : Math.floor(minutesOfClock(last) / minutesPerHour);
}

const firstNaturalHour: Readonly<Record<DayPart, number>> = {
  dawn: 0,
  morning: 6,
  forenoon: 9,
  noon: 12,
  afternoon: 14,
  evening: 18,
  night: 21,
};

function isPastMidnightAfter(previous: BeatTime | undefined, point: ReadPoint): boolean {
  const before: number | undefined = previous === undefined ? undefined : lastHourOf(previous);
  const hour: number | undefined =
    point.clock === undefined
      ? point.part === 'dawn'
        ? 0
        : undefined
      : Math.floor(minutesOfClock(point.clock) / minutesPerHour);

  return (
    before !== undefined &&
    hour !== undefined &&
    hour < morningStartHour &&
    before > hour &&
    (before >= eveningStartHour || point.isNightWord)
  );
}

function untilOf(point: ReadPoint | undefined, start: ReadPoint | undefined): string | undefined {
  if (point?.clock === undefined || start?.clock === undefined || point.part !== undefined) {
    return point?.clock ?? point?.part;
  }

  const startMinutes: number = minutesOfClock(start.clock);
  const endMinutes: number = minutesOfClock(point.clock);
  const halfDay: number = hoursOnClockFace * minutesPerHour;
  const isWrittenWithoutPart: boolean = endMinutes < startMinutes && endMinutes + halfDay > startMinutes;
  return isWrittenWithoutPart && endMinutes + halfDay < hoursPerDay * minutesPerHour
    ? formatClock(Math.floor((endMinutes + halfDay) / minutesPerHour), endMinutes % minutesPerHour)
    : point.clock;
}

interface ReadSpan {
  readonly start?: ReadPoint;
  readonly until?: string;
  readonly notes: readonly string[];
}

function readSpan(clause: string): ReadSpan {
  const startMark: RegExpExecArray | null = spanStartPattern.exec(clause);
  if (startMark !== null) {
    const start: ReadPoint | undefined = readPoint(clause.slice(0, startMark.index));
    const end: ReadPoint | undefined = readPoint(
      clause.slice(startMark.index + startMark[0].length).replace(spanEndPattern, ' '),
    );
    return { start, until: untilOf(end, start), notes: [start?.rest ?? '', end?.rest ?? ''] };
  }

  const point: ReadPoint | undefined = readPoint(clause.replace(spanEndPattern, ' '));
  return spanEndPattern.test(clause)
    ? { until: untilOf(point, undefined), notes: [point?.rest ?? ''] }
    : { start: point, notes: [point?.rest ?? ''] };
}

function chooseTimeClause(clauses: readonly string[]): number {
  const withClock: number = clauses.findIndex((clause) => clockPattern.test(clause));
  return withClock >= 0 ? withClock : clauses.findIndex((clause) => findDayPartWord(clause) !== undefined);
}

export function readBeatTime(text: string, { previous, from }: ReadBeatTimeContext): BeatTime {
  const dayChange: DayChangeFound = takeDayChange(text.trim());
  const clauses: string[] = dayChange.rest
    .split(',')
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
  const chosen: number = chooseTimeClause(clauses);
  const span: ReadSpan = chosen < 0 ? { notes: [] } : readSpan(clauses[chosen] as string);
  const isAfterMidnight: boolean =
    dayChange.days === 0 && dayChange.day === undefined && span.start !== undefined && isPastMidnightAfter(previous, span.start);
  const note: string = [...span.notes, ...clauses.filter((_, index) => index !== chosen)]
    .filter((part) => part.length > 0)
    .join(', ');
  const relativeDay: number = previous === undefined ? 1 : previous.day + dayChange.days + (isAfterMidnight ? 1 : 0);
  const day: number = dayChange.day ?? relativeDay;
  const hasPoint: boolean = span.start !== undefined || span.until !== undefined;

  return {
    day,
    ...(span.start?.clock === undefined ? {} : { clock: span.start.clock }),
    ...(span.start?.part === undefined ? {} : { part: span.start.part }),
    ...(span.until === undefined ? {} : { until: span.until }),
    ...(note.length > 0 || !hasPoint ? { note: note.length > 0 ? note : text.trim() } : {}),
    from,
  };
}

function describeMinute(minute: number): string {
  if (minute === 0) {
    return '';
  }
  return minute === halfPastMinutes ? ' 반' : ` ${minute}분`;
}

export const asideWords: Readonly<Record<BeatAside, string>> = {
  past: '회상',
  meanwhile: '앞 대목과 같은 때 다른 곳',
};

function dayPartOfHour(hour: number): DayPart {
  return spokenParts.find(({ untilHour }) => hour < untilHour)?.part ?? 'night';
}

export function dayPartOfClock(clock: string): DayPart {
  const part: DayPart = dayPartOfHour(Math.floor(minutesOfClock(clock) / minutesPerHour));
  return part === 'afternoon' && minutesOfClock(clock) >= eveningStartHour * minutesPerHour ? 'evening' : part;
}

function describeClock(clock: string): string {
  const minutes: number = minutesOfClock(clock);
  const hour: number = Math.floor(minutes / minutesPerHour);
  const minute: number = minutes % minutesPerHour;
  const hourOnFace: number = hour % hoursOnClockFace === 0 ? hoursOnClockFace : hour % hoursOnClockFace;
  return `${dayPartLabels[dayPartOfHour(hour)]} ${hourOnFace}시${describeMinute(minute)}`;
}

export function describeTimePoint(point: string): string {
  return isDayPart(point) ? dayPartLabels[point] : describeClock(point);
}

export function describeBeatTime(time: BeatTime): string {
  const start: string | undefined = time.clock ?? time.part;
  const startText: string = start === undefined ? '' : describeTimePoint(start);
  const spanText: string =
    time.until === undefined
      ? startText
      : `${startText}${startText.length > 0 ? '부터 ' : ''}${describeTimePoint(time.until)}까지`;
  const point: string = [time.day > 1 ? `${time.day}일째` : '', spanText]
    .filter((part) => part.length > 0)
    .join(' ');

  return [point, time.note ?? ''].filter((part) => part.length > 0).join(', ');
}
