import { describeTimePoint } from '#format/format/beatTimeText';
import type { ChronologyEvent, ChronologyWhen, StoryChronology } from '#format/format/chronology';
import {
  isInvolved,
  isSecretAt,
  isToldAt,
  knowersAt,
  learnersHere,
  learnersLater,
} from '#format/format/chronologyKnowledge';
import {
  arrangeChronology,
  castOfScene,
  type ChronologyRow,
  type ChronologySceneSketch,
} from '#format/format/chronologyTable';
import { describeChronologyPoint, describeChronologyWhen, describeStoryAgo } from '#format/format/chronologyWhen';

export type ChronologyCheckReason = 'secret' | 'no-knower';

export interface ToldChronologyEvent {
  readonly event: ChronologyEvent;
  readonly line: string;
}

export interface CheckedChronologyEvent {
  readonly event: ChronologyEvent;
  readonly line: string;
  readonly why: ChronologyCheckReason;
}

export interface ChronologyTelling {
  readonly gap?: string;
  readonly told: readonly ToldChronologyEvent[];
  readonly checkOnly: readonly CheckedChronologyEvent[];
  readonly overLimit: readonly string[];
}

export interface ChronologyTellingInput {
  readonly chronology: StoryChronology;
  readonly scenes: readonly ChronologySceneSketch[];
  readonly sceneId: string;
  readonly focal?: string;
  readonly nameOf: (id: string) => string;
}

export interface ToldChronologyLine {
  readonly event: string;
  readonly line: string;
}

export interface CheckOnlyChronologyEvent extends ToldChronologyLine {
  readonly why: ChronologyCheckReason;
}

export interface ToldChronology {
  readonly gap?: string;
  readonly told: readonly ToldChronologyLine[];
  readonly checkOnly: readonly CheckOnlyChronologyEvent[];
  readonly overLimit?: readonly string[];
}

export interface ChronologyHashInput {
  readonly gap?: string;
  readonly told: readonly ChronologyEvent[];
  readonly checkOnly: readonly ChronologyEvent[];
}

interface TellingFrame {
  readonly input: ChronologyTellingInput;
  readonly cast: readonly string[];
  readonly rows: readonly ChronologyRow[];
}

interface Picked<T> {
  readonly kept: readonly T[];
  readonly dropped: readonly string[];
}

export const chronologyLineLimit: number = 8;

const daysBefore: readonly string[] = ['같은 날', '하루 전', '이틀 전', '사흘 전', '나흘 전'];
const daysAfter: readonly string[] = ['같은 날', '다음 날', '이틀 뒤', '사흘 뒤', '나흘 뒤'];
const daysPerYear: number = 365;
const daysPerMonth: number = 30;
const unknownMinute: number = Number.MAX_SAFE_INTEGER;

const emptyTelling: ChronologyTelling = { told: [], checkOnly: [], overLimit: [] };

function isFilled(text: string | undefined): text is string {
  return text !== undefined && text.length > 0;
}

function describeApproximate(days: number, suffix: string): string {
  if (days >= daysPerYear) {
    return `약 ${Math.round(days / daysPerYear)}년 ${suffix}`;
  }

  return days >= daysPerMonth ? `약 ${Math.round(days / daysPerMonth)}개월 ${suffix}` : `약 ${days}일 ${suffix}`;
}

function describeDistance(days: number, isApproximate: boolean, words: readonly string[], suffix: string): string {
  if (days === 0) {
    return '같은 날';
  }

  return isApproximate ? describeApproximate(days, suffix) : (words[days] ?? `${days}일 ${suffix}`);
}

function pointText(when: ChronologyWhen): string {
  const start: string | undefined = when.clock ?? when.part;
  return start === undefined ? '' : describeTimePoint(start);
}

function isApproximateBetween(left: ChronologyRow, right: ChronologyRow | undefined): boolean {
  return left.when.before !== undefined || right?.when.before !== undefined;
}

function previousPresent(frame: TellingFrame, current: ChronologyRow): ChronologyRow | undefined {
  const earlier: readonly ChronologySceneSketch[] = frame.input.scenes
    .filter((scene) => scene.order < (current.order ?? 0))
    .sort((left, right) => right.order - left.order);
  for (const scene of earlier) {
    const row: ChronologyRow | undefined = frame.rows.find((candidate) => candidate.kind === 'scene' && candidate.id === scene.id);
    if (row?.aside === undefined) {
      return row;
    }
  }

  return undefined;
}

function describeAsideGap(current: ChronologyRow, previous: ChronologyRow | undefined): string | undefined {
  if (previous === undefined) {
    return current.when.before === undefined
      ? undefined
      : `회상: ${[`이야기가 시작되기 ${describeStoryAgo(current.when.before)}`, pointText(current.when)].filter(isFilled).join(', ')}`;
  }

  const days: number = previous.dayIndex - current.dayIndex;
  const distance: string = describeDistance(Math.abs(days), isApproximateBetween(current, previous), daysBefore, '전');
  const when: string = days === 0 ? distance : `앞 씬보다 ${distance}`;
  return `회상: ${[when, pointText(current.when)].filter(isFilled).join(', ')}`;
}

function describeGap(frame: TellingFrame, current: ChronologyRow): string | undefined {
  const previous: ChronologyRow | undefined = previousPresent(frame, current);
  if (current.aside !== undefined) {
    return describeAsideGap(current, previous);
  }

  if (previous === undefined) {
    return undefined;
  }

  const days: number = current.dayIndex - previous.dayIndex;
  const isApproximate: boolean = isApproximateBetween(current, previous);
  const distance: string =
    days >= 0
      ? describeDistance(days, isApproximate, daysAfter, '뒤')
      : `앞 씬보다 ${describeDistance(-days, isApproximate, daysBefore, '전')}`;
  return `앞 씬과의 사이: ${[distance, pointText(current.when)].filter(isFilled).join(', ')}`;
}

function isBefore(row: ChronologyRow, scene: ChronologyRow): boolean {
  if (row.dayIndex !== scene.dayIndex) {
    return row.dayIndex < scene.dayIndex;
  }

  return row.minute !== undefined && scene.minute !== undefined && row.minute < scene.minute;
}

function mayBeAfter(row: ChronologyRow, scene: ChronologyRow | undefined): boolean {
  if (scene === undefined) {
    return true;
  }

  if (row.dayIndex !== scene.dayIndex) {
    return row.dayIndex > scene.dayIndex;
  }

  return row.minute === undefined || scene.minute === undefined || row.minute >= scene.minute;
}

function lastAppearance(frame: TellingFrame, current: ChronologyRow, who: string): ChronologyRow | undefined {
  return frame.rows
    .filter(
      (row) =>
        row.kind === 'scene' &&
        row.aside === undefined &&
        (row.order ?? 0) < (current.order ?? 0) &&
        row.who.includes(who),
    )
    .sort((left, right) => (right.order ?? 0) - (left.order ?? 0))[0];
}

function isRevealedHere(event: ChronologyEvent, sceneId: string): boolean {
  return event.reveal === sceneId || learnersHere(event, sceneId).length > 0;
}

function eventsSinceLastSeen(frame: TellingFrame, current: ChronologyRow): ChronologyRow[] {
  const { scenes, sceneId, chronology } = frame.input;
  const byId: ReadonlyMap<string, ChronologyEvent> = new Map(chronology.events.map((event) => [event.id, event]));
  const lastSeen: ReadonlyMap<string, ChronologyRow | undefined> = new Map(
    frame.cast.map((who) => [who, lastAppearance(frame, current, who)]),
  );
  return frame.rows.filter((row) => {
    const event: ChronologyEvent | undefined = row.kind === 'event' ? byId.get(row.id) : undefined;
    if (event === undefined || !isBefore(row, current) || !isToldAt(event, scenes, sceneId, frame.cast)) {
      return false;
    }

    const isSinceSeen: boolean = frame.cast.some((who) => row.who.includes(who) && mayBeAfter(row, lastSeen.get(who)));
    return isSinceSeen || (isRevealedHere(event, sceneId) && isInvolved(event, frame.cast));
  });
}

function namesOf(frame: TellingFrame, ids: Iterable<string>): string {
  return [...ids].map(frame.input.nameOf).join(', ');
}

function knowledgeNote(frame: TellingFrame, event: ChronologyEvent, knowers: ReadonlySet<string>): string | undefined {
  const { focal, sceneId } = frame.input;
  if (focal === undefined || (event.who ?? []).includes(focal)) {
    return undefined;
  }

  if (knowers.has(focal)) {
    return '시점 인물도 앎';
  }

  return learnersHere(event, sceneId).includes(focal) ? '시점 인물은 이 씬에서 알게 됨' : '시점 인물은 모름';
}

function describeEvent(frame: TellingFrame, event: ChronologyEvent, when: string): string {
  const place: string = event.place === undefined ? '' : ` (${frame.input.nameOf(event.place)})`;
  return `${when}, ${namesOf(frame, event.who ?? [])}: ${event.what}${place}`;
}

function toldLine(frame: TellingFrame, row: ChronologyRow, event: ChronologyEvent, current: ChronologyRow): string {
  const { scenes, sceneId } = frame.input;
  const knowers: ReadonlySet<string> = knowersAt(event, scenes, sceneId);
  const distance: string = describeDistance(
    current.dayIndex - row.dayIndex,
    isApproximateBetween(row, current),
    daysBefore,
    '전',
  );
  const notes: readonly string[] = [
    knowledgeNote(frame, event, knowers),
    isSecretAt(event, scenes, sceneId) ? `아직 밝히지 않은 일, 아는 인물: ${namesOf(frame, knowers)}` : undefined,
    event.reveal === sceneId ? '이 씬에서 밝혀짐' : undefined,
  ].filter(isFilled);
  const when: string = [distance, describeChronologyPoint(event.when)].filter(isFilled).join(' ');
  return [describeEvent(frame, event, when), ...notes].join(' · ');
}

function pickTold(frame: TellingFrame, current: ChronologyRow): Picked<ToldChronologyEvent> {
  const byId: ReadonlyMap<string, ChronologyEvent> = new Map(frame.input.chronology.events.map((event) => [event.id, event]));
  const told: readonly ToldChronologyEvent[] = eventsSinceLastSeen(frame, current).flatMap((row) => {
    const event: ChronologyEvent | undefined = byId.get(row.id);
    return event === undefined ? [] : [{ event, line: toldLine(frame, row, event, current) }];
  });
  const cut: number = Math.max(0, told.length - chronologyLineLimit);
  return { kept: told.slice(cut), dropped: told.slice(0, cut).map(({ event }) => event.id) };
}

function checkLine(frame: TellingFrame, event: ChronologyEvent): string {
  const { chronology, scenes, sceneId } = frame.input;
  const knowers: ReadonlySet<string> = knowersAt(event, scenes, sceneId);
  const here: readonly string[] = learnersHere(event, sceneId);
  const later: readonly string[] = learnersLater(event, scenes, sceneId);
  return [
    describeEvent(frame, event, describeChronologyWhen(event.when, chronology.date)),
    `아는 인물: ${knowers.size === 0 ? '없음' : namesOf(frame, knowers)}`,
    here.length === 0 ? undefined : `이 씬에서 알게 되는 인물: ${namesOf(frame, here)}`,
    later.length === 0 ? undefined : `뒤의 씬에서 알게 되는 인물: ${namesOf(frame, later)}`,
  ]
    .filter(isFilled)
    .join(' · ');
}

function compareEvents(frame: TellingFrame, left: ChronologyEvent, right: ChronologyEvent): number {
  const rowOf = (event: ChronologyEvent): ChronologyRow | undefined =>
    frame.rows.find((row) => row.kind === 'event' && row.id === event.id);
  const leftRow: ChronologyRow | undefined = rowOf(left);
  const rightRow: ChronologyRow | undefined = rowOf(right);
  return (
    (leftRow?.dayIndex ?? 0) - (rightRow?.dayIndex ?? 0) ||
    (leftRow?.minute ?? unknownMinute) - (rightRow?.minute ?? unknownMinute)
  );
}

function pickChecked(frame: TellingFrame, told: readonly ToldChronologyEvent[]): Picked<CheckedChronologyEvent> {
  const { chronology, scenes, sceneId } = frame.input;
  const toldIds: ReadonlySet<string> = new Set(told.map(({ event }) => event.id));
  const checked: readonly CheckedChronologyEvent[] = chronology.events
    .filter((event) => !toldIds.has(event.id) && isSecretAt(event, scenes, sceneId) && isInvolved(event, frame.cast))
    .sort((left, right) => compareEvents(frame, left, right))
    .map((event) => ({
      event,
      line: checkLine(frame, event),
      why: event.tell === true && !isToldAt(event, scenes, sceneId, frame.cast) ? 'no-knower' : 'secret',
    }));
  return {
    kept: checked.slice(0, chronologyLineLimit),
    dropped: checked.slice(chronologyLineLimit).map(({ event }) => event.id),
  };
}

export function tellChronology(input: ChronologyTellingInput): ChronologyTelling {
  const sketch: ChronologySceneSketch | undefined = input.scenes.find((scene) => scene.id === input.sceneId);
  if (sketch === undefined) {
    return emptyTelling;
  }

  const rows: readonly ChronologyRow[] = arrangeChronology(input.chronology, input.scenes).rows;
  const current: ChronologyRow | undefined = rows.find((row) => row.kind === 'scene' && row.id === input.sceneId);
  const frame: TellingFrame = { input, cast: castOfScene(sketch), rows };
  const told: Picked<ToldChronologyEvent> =
    current === undefined || current.aside !== undefined ? { kept: [], dropped: [] } : pickTold(frame, current);
  const checked: Picked<CheckedChronologyEvent> = pickChecked(frame, told.kept);
  const gap: string | undefined = current === undefined ? undefined : describeGap(frame, current);

  return {
    ...(gap === undefined ? {} : { gap }),
    told: told.kept,
    checkOnly: checked.kept,
    overLimit: [...told.dropped, ...checked.dropped],
  };
}

export function chronologyPromptLines(telling: ChronologyTelling | undefined): string[] {
  return telling === undefined ? [] : [telling.gap, ...telling.told.map(({ line }) => line)].filter(isFilled);
}

export function chronologyCheckLines(telling: ChronologyTelling | undefined): string[] {
  return telling === undefined ? [] : telling.checkOnly.map(({ line }) => line);
}

function isQuiet(telling: ChronologyTelling | undefined): telling is undefined {
  return telling === undefined || (telling.gap === undefined && telling.told.length === 0 && telling.checkOnly.length === 0);
}

export function describeToldChronology(telling: ChronologyTelling | undefined): ToldChronology | undefined {
  if (isQuiet(telling)) {
    return undefined;
  }

  return {
    ...(telling.gap === undefined ? {} : { gap: telling.gap }),
    told: telling.told.map(({ event, line }) => ({ event: event.id, line })),
    checkOnly: telling.checkOnly.map(({ event, line, why }) => ({ event: event.id, line, why })),
    ...(telling.overLimit.length === 0 ? {} : { overLimit: telling.overLimit }),
  };
}

export function chronologyHashInput(telling: ChronologyTelling | undefined): ChronologyHashInput | undefined {
  if (isQuiet(telling)) {
    return undefined;
  }

  return {
    ...(telling.gap === undefined ? {} : { gap: telling.gap }),
    told: telling.told.map(({ event }) => event),
    checkOnly: telling.checkOnly.map(({ event }) => event),
  };
}
