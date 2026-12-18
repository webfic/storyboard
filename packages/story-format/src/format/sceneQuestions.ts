import { dayParts, type BeatTime, type DayPart, type SceneAnchor } from '#format/element/beatTime';
import { dayPartLabels, describeTimePoint, readBeatTime } from '#format/format/beatTimeText';
import type { ChronologyEvent, ChronologyScene, StoryChronology } from '#format/format/chronology';

export type SceneQuestionId = 'start' | 'appointments';

export const sceneQuestionIds: readonly [SceneQuestionId, ...SceneQuestionId[]] = ['start', 'appointments'];

export interface KnownAppointment {
  readonly day: number;
  readonly clock?: string;
  readonly part?: DayPart;
  readonly what: string;
}

export interface SceneQuestionInput {
  readonly anchors: readonly SceneAnchor[];
  readonly timeText?: string;
  readonly knownAppointments: readonly KnownAppointment[];
  readonly hasNoAppointments: boolean;
}

export interface SceneQuestionChoice {
  readonly label: string;
  readonly part?: DayPart;
  readonly isNone?: boolean;
}

export interface SceneQuestion {
  readonly id: SceneQuestionId;
  readonly question: string;
  readonly hint: string;
  readonly choices: readonly SceneQuestionChoice[];
}

export type SceneAnswer =
  | { readonly kind: 'choice'; readonly index: number }
  | { readonly kind: 'written'; readonly text: string };

export type SceneAnswerReading =
  | { readonly ok: true; readonly anchors: readonly SceneAnchor[]; readonly hasNoAppointments: boolean }
  | { readonly ok: false; readonly problem: string };

const startQuestion: SceneQuestion = {
  id: 'start',
  question: '이 씬은 언제 시작하나요?',
  hint: '때를 고르거나 시각을 적어 주세요 (예: 오후 3시 40분). 씬이 놓인 날은 연대기가 맡습니다.',
  choices: dayParts.map((part: DayPart): SceneQuestionChoice => ({ label: dayPartLabels[part], part })),
};

const appointmentsQuestion: SceneQuestion = {
  id: 'appointments',
  question: '이 씬에 시각이 정해진 약속이 있나요? (기차 시간, 면접, 마감처럼 늦출 수 없는 일)',
  hint: '때와 무엇인지를 함께 적어 주세요 (예: 오후 4시 기차). 여럿이면 ; 로 나눕니다. 다음 날이면 «2일째 아침 9시 면접».',
  choices: [{ label: '없습니다', isNone: true }],
};

function startOfText(timeText: string | undefined): BeatTime | undefined {
  if (timeText === undefined) {
    return undefined;
  }

  const time: BeatTime = readBeatTime(timeText, { from: 'author' });
  return time.clock === undefined && time.part === undefined ? undefined : time;
}

export function isSceneStartKnown(input: Pick<SceneQuestionInput, 'anchors' | 'timeText'>): boolean {
  return input.anchors.some(({ kind }) => kind === 'start') || startOfText(input.timeText) !== undefined;
}

export function findOpenSceneQuestions(input: SceneQuestionInput): SceneQuestion[] {
  const areAppointmentsKnown: boolean =
    input.hasNoAppointments ||
    input.knownAppointments.length > 0 ||
    input.anchors.some(({ kind }) => kind === 'appointment');

  return [
    ...(isSceneStartKnown(input) ? [] : [startQuestion]),
    ...(areAppointmentsKnown ? [] : [appointmentsQuestion]),
  ];
}

function pointOf(time: BeatTime): Pick<SceneAnchor, 'clock' | 'part'> {
  return time.clock === undefined ? (time.part === undefined ? {} : { part: time.part }) : { clock: time.clock };
}

function readStart(text: string): SceneAnswerReading {
  const time: BeatTime = readBeatTime(text, { from: 'author' });
  if (time.clock === undefined && time.part === undefined) {
    return { ok: false, problem: `시작하는 때로 읽지 못했습니다: ${text} (예: 저녁, 오후 3시 40분)` };
  }
  if (time.day !== 1) {
    return { ok: false, problem: '씬은 1일째에 시작합니다. 씬이 놓인 날은 storyboard chronology place 로 적어 주세요.' };
  }

  return { ok: true, anchors: [{ kind: 'start', day: 1, ...pointOf(time), from: 'author' }], hasNoAppointments: false };
}

function readAppointment(text: string): SceneAnchor | string {
  const time: BeatTime = readBeatTime(text, { from: 'author' });
  if (time.clock === undefined && time.part === undefined) {
    return `약속의 때를 읽지 못했습니다: ${text} (예: 오후 4시 기차)`;
  }
  if (time.note === undefined) {
    return `무엇인지도 함께 적어 주세요: ${text} (예: 오후 4시 기차)`;
  }

  return { kind: 'appointment', day: time.day, ...pointOf(time), what: time.note, from: 'author' };
}

function readAppointments(text: string): SceneAnswerReading {
  const readings: readonly (SceneAnchor | string)[] = text
    .split(/[;\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map(readAppointment);
  const problem: string | undefined = readings.find((reading): reading is string => typeof reading === 'string');
  const anchors: readonly SceneAnchor[] = readings.filter((reading): reading is SceneAnchor => typeof reading !== 'string');

  return problem !== undefined
    ? { ok: false, problem }
    : anchors.length === 0
      ? { ok: false, problem: '약속을 적어 주세요 (예: 오후 4시 기차).' }
      : { ok: true, anchors, hasNoAppointments: false };
}

function readChoice(question: SceneQuestion, index: number): SceneAnswerReading {
  const choice: SceneQuestionChoice | undefined = question.choices[index - 1];
  if (choice === undefined) {
    return { ok: false, problem: `1부터 ${question.choices.length}까지의 번호로 골라 주세요.` };
  }

  return choice.part === undefined
    ? { ok: true, anchors: [], hasNoAppointments: choice.isNone === true }
    : { ok: true, anchors: [{ kind: 'start', day: 1, part: choice.part, from: 'author' }], hasNoAppointments: false };
}

export function readSceneAnswer(question: SceneQuestion, answer: SceneAnswer): SceneAnswerReading {
  if (answer.kind === 'choice') {
    return readChoice(question, answer.index);
  }

  return question.id === 'start' ? readStart(answer.text) : readAppointments(answer.text);
}

function appointmentOf(event: ChronologyEvent, placedDay: number, cast: readonly string[]): KnownAppointment[] {
  const { day, clock, part } = event.when;
  const isForCast: boolean = (event.who ?? []).some((who) => cast.includes(who));
  if (day !== placedDay || !isForCast || (clock === undefined && part === undefined)) {
    return [];
  }

  return [{ day: 1, ...(clock === undefined ? { part } : { clock }), what: event.what }];
}

export function knownAppointmentsOf(
  chronology: StoryChronology | undefined,
  sceneId: string,
  cast: readonly string[],
): KnownAppointment[] {
  const placement: ChronologyScene | undefined = chronology?.scenes.find(({ scene }) => scene === sceneId);
  const placedDay: number | undefined = placement?.aside === undefined ? placement?.day : undefined;
  if (chronology === undefined || placedDay === undefined) {
    return [];
  }

  return chronology.events.flatMap((event) => appointmentOf(event, placedDay, cast));
}

export function describeSceneAnchor(anchor: SceneAnchor): string {
  const point: string = describeTimePoint(anchor.clock ?? anchor.part ?? 'morning');
  const when: string = anchor.day > 1 ? `${anchor.day}일째 ${point}` : point;
  return anchor.kind === 'start' ? `시작 ${when}` : `약속 ${when} ${anchor.what ?? ''}`.trim();
}

export function describeKnownAppointment(appointment: KnownAppointment): string {
  const point: string = describeTimePoint(appointment.clock ?? appointment.part ?? 'morning');
  const when: string = appointment.day > 1 ? `${appointment.day}일째 ${point}` : point;
  return `${when} ${appointment.what}`;
}
