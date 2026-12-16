import { stripQuotedDialogue } from '#drafts/pipeline/sentenceFrames';

const minutesPerHour: number = 60;
const halfPastMinutes: number = 30;
const hoursOnClockFace: number = 12;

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
const sinoDigits: string = '일이삼사오육칠팔구';

const dayPeriodSource: string = '(?:새벽|아침|오전|점심|낮|오후|저녁|밤)';
const colonClockSource: string = '(\\d{1,2}):(\\d{2})';
const spokenHourSource: string =
  '(\\d{1,2}|열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\\s*시(?!간|각|절|작)';
const spokenMinuteSource: string = `(?:\\s*(반)|\\s*(\\d{1,2}|[${sinoDigits}십]{1,4})\\s*분)?`;
const clockSource: string = `(?<![가-힣\\d])(?:${dayPeriodSource}\\s*)?(?:${colonClockSource}|${spokenHourSource}${spokenMinuteSource})`;

const clockQualifierSource: string =
  '(?:\\s*(?:정각|직전|직후|무렵|즈음|쯤|경|께)|[을를]\\s[^,]{1,8}(?:시각|때|참))?';
const sentenceEndSource: string = '[.!?…]*$';
const clockSentencePattern: RegExp = new RegExp(
  `^${clockSource}(?:${clockQualifierSource}(?:,|(?:이었다|였다|이다)?${sentenceEndSource})|[이가]\\s*(?:되었다|됐다)${sentenceEndSource})`,
);
const clockPattern: RegExp = new RegExp(clockSource, 'g');

const coordinateMarkerPattern: RegExp = /⟪[^⟪⟫\n]*⟫/g;
const sentenceBoundaryPattern: RegExp = /\n|(?<=[.!?…])\s+/;

function parseSinoNumber(text: string): number {
  const [tens, ones]: string[] = text.includes('십') ? text.split('십') : ['', text];
  const digitOf = (digit: string | undefined): number => sinoDigits.indexOf(digit || ' ') + 1;

  return (text.includes('십') ? (digitOf(tens) || 1) * 10 : 0) + digitOf(ones);
}

function parseMinutes(half: string | undefined, minute: string | undefined): number {
  if (half !== undefined) {
    return halfPastMinutes;
  }
  if (minute === undefined) {
    return 0;
  }

  return /^\d+$/.test(minute) ? Number(minute) : parseSinoNumber(minute);
}

function clockFaceMinutes(match: RegExpMatchArray): number {
  const [, colonHour, colonMinute, hour, half, minute] = match;
  const hours: number = Number(colonHour ?? nativeHours[hour ?? ''] ?? hour);

  return (
    (hours % hoursOnClockFace) * minutesPerHour +
    parseMinutes(half, colonMinute ?? minute)
  );
}

function listClockTimes(beatTimes: readonly string[]): Set<number> {
  return new Set(
    beatTimes.flatMap((time) => [...time.matchAll(clockPattern)].map(clockFaceMinutes)),
  );
}

function narrationOf(text: string): string {
  return stripQuotedDialogue(text.replace(coordinateMarkerPattern, ''));
}

function withSingleSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function findClockSentences(text: string, beatTimes: readonly string[]): string[] {
  const clockTimes: Set<number> = listClockTimes(beatTimes);
  if (clockTimes.size === 0) {
    return [];
  }

  return narrationOf(text)
    .split(sentenceBoundaryPattern)
    .map((sentence) => sentence.trim())
    .filter((sentence) => {
      const match: RegExpMatchArray | null = clockSentencePattern.exec(sentence);
      return match !== null && clockTimes.has(clockFaceMinutes(match));
    });
}

export function findCopiedBeatTimes(text: string, beatTimes: readonly string[]): string[] {
  const narration: string = withSingleSpaces(narrationOf(text));
  const qualifiedTimes: string[] = beatTimes
    .filter((time) => time.includes(',') && listClockTimes([time]).size > 0)
    .map(withSingleSpaces);

  return [...new Set(qualifiedTimes)].filter((time) => narration.includes(time));
}
