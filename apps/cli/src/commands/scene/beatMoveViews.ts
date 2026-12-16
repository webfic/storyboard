import type { BeatMove } from '@storyboard/story-app';

const minutesPerHour: number = 60;

type BeatMoveEnd = BeatMove['from'];

function describeMoveEnd(end: BeatMoveEnd): string {
  return `비트 ${end.beat} (${end.time === undefined ? '' : `${end.time} · `}${end.place})`;
}

function describeMinutes(minutes: number): string {
  const hours: number = Math.floor(minutes / minutesPerHour);
  const rest: number = minutes % minutesPerHour;

  return [hours > 0 ? `${hours}시간` : '', rest > 0 ? `${rest}분` : '']
    .filter((part) => part.length > 0)
    .join(' ');
}

function describeBeatMove(move: BeatMove): string {
  const elapsed: string =
    move.minutesBetween === undefined || move.minutesBetween === 0
      ? ''
      : `, ${describeMinutes(move.minutesBetween)} 뒤`;

  return `- ${move.character}: ${describeMoveEnd(move.from)} → ${describeMoveEnd(move.to)}, 사이 비트 ${move.skippedBeats}개${elapsed}`;
}

export function describeMovesToCheck(moves: readonly BeatMove[]): string[] {
  return moves.length === 0
    ? []
    : [
        `동선 확인 ${moves.length}곳: 비트에 없는 동안 자리를 옮긴 인물입니다. 비트 글은 읽지 않으니, 경위를 이미 적었으면 넘어가세요.`,
        ...moves.map(describeBeatMove),
      ];
}
