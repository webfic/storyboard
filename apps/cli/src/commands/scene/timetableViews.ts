import {
  describeBeatTime,
  type BeatPresence,
  type BeatRelation,
  type OffscreenEntry,
  type TimetableBeat,
  type TimetableIssue,
  type ValueOrigin,
} from '@storyboard/story-format';

const minutesPerHour: number = 60;
const minutesPerDay: number = 24 * minutesPerHour;

const originLabels: Readonly<Record<ValueOrigin, string>> = {
  author: '작가',
  derived: '계산',
  agent: '에이전트',
};

const asideLabels: Readonly<Record<'past' | 'meanwhile', string>> = {
  past: '회상',
  meanwhile: '같은 때 다른 곳',
};

export function describeMinutes(minutes: number): string {
  const days: number = Math.floor(minutes / minutesPerDay);
  const hours: number = Math.floor((minutes % minutesPerDay) / minutesPerHour);
  const rest: number = minutes % minutesPerHour;

  return [days > 0 ? `${days}일` : '', hours > 0 ? `${hours}시간` : '', rest > 0 ? `${rest}분` : '']
    .filter((part) => part.length > 0)
    .join(' ');
}

function describeGap(relation: BeatRelation): string {
  switch (relation.kind) {
    case 'first':
      return '';
    case 'aside':
      return asideLabels[relation.aside];
    case 'same':
      return '같은 때';
    case 'later':
      return `${describeMinutes(relation.minutes)} 뒤`;
    case 'jump':
      return relation.minutes === undefined ? '때가 바뀜' : `${describeMinutes(relation.minutes)} 뒤, 건너뜀`;
    case 'back':
      return relation.minutes === undefined ? '앞으로 돌아감' : `${describeMinutes(relation.minutes)} 앞으로 돌아감`;
    case 'unknown':
      return '';
  }
}

function describeRelation(number: number, relation: BeatRelation): string {
  const gap: string = describeGap(relation);
  const isMeasuredFromEarlierBeat: boolean = 'after' in relation && relation.after !== number - 1;
  return isMeasuredFromEarlierBeat && 'after' in relation ? `비트 ${relation.after}에서 ${gap}` : gap;
}

function describeTimetableBeat({ number, time, relation }: TimetableBeat): string {
  const timeText: string = time === undefined ? '시각 없음' : `${describeBeatTime(time)} (${originLabels[time.from]})`;
  return [`  비트 ${number}`, timeText, describeRelation(number, relation)].filter((part) => part.length > 0).join(' · ');
}

export function describeTimetable(timetable: readonly TimetableBeat[]): string[] {
  const hasPlace: boolean = timetable.some(({ time, relation }) => time !== undefined || relation.kind === 'aside');
  return hasPlace ? ['시각표:', ...timetable.map(describeTimetableBeat)] : [];
}

export interface OffscreenStretch extends Omit<OffscreenEntry, 'who' | 'place'> {
  readonly who: string;
  readonly place?: string;
  readonly fromBeat: number;
  readonly toBeat: number;
}

export function listOffscreenStretches(timetable: readonly TimetableBeat[]): readonly OffscreenStretch[] {
  const stretches: Map<string, OffscreenStretch> = new Map<string, OffscreenStretch>();
  for (const { number, presences } of timetable) {
    for (const { who, place, offscreen } of presences satisfies readonly BeatPresence[]) {
      if (offscreen === undefined) {
        continue;
      }
      const { sinceBeat, ...entry } = offscreen;
      stretches.set(`${who}:${sinceBeat}`, {
        who,
        ...(place === undefined ? {} : { place }),
        ...entry,
        fromBeat: sinceBeat,
        toBeat: number,
      });
    }
  }

  return [...stretches.values()].sort((left, right) => left.fromBeat - right.fromBeat);
}

function describeKnown(known: boolean | number): string {
  if (typeof known === 'number') {
    return `비트 ${known}에서 알게 됨`;
  }
  return known ? '시점 인물이 앎' : '시점 인물은 모름';
}

export function describeOffscreen(stretches: readonly OffscreenStretch[]): string[] {
  return stretches.length === 0
    ? []
    : [
        `화면 밖 ${stretches.length}건:`,
        ...stretches.map(({ who, place, doing, known, from, fromBeat, toBeat }) => {
          const beats: string = fromBeat === toBeat ? `비트 ${fromBeat}` : `비트 ${fromBeat}–${toBeat}`;
          return `- ${beats} ${who}: ${place === undefined ? '' : `${place}, `}${doing} (${originLabels[from]} · ${describeKnown(known)})`;
        }),
      ];
}

function describeTimeIssue(issue: TimetableIssue): string {
  if (issue.kind === 'missing-time') {
    return `- 비트 ${issue.beat}: 앞뒤 비트에는 시각이 있는데 이 비트에는 없습니다.`;
  }

  if (issue.kind === 'unmarked-aside') {
    return `- 비트 ${issue.beat}: ${asideLabels[issue.aside]}으로 읽히는데 표시가 없습니다. 맞으면 --aside ${issue.aside} 로 표시하세요.`;
  }

  const gap: string = issue.minutes === undefined ? '' : ` ${describeMinutes(issue.minutes)}`;
  return `- 비트 ${issue.beat}: 비트 ${issue.after}보다${gap} 앞섭니다. 회상이면 --aside past, 같은 때 다른 곳이면 --aside meanwhile 로 표시하세요.`;
}

export function describeTimesToCheck(issues: readonly TimetableIssue[]): string[] {
  return issues.length === 0 ? [] : [`시각 확인 ${issues.length}곳:`, ...issues.map(describeTimeIssue)];
}
