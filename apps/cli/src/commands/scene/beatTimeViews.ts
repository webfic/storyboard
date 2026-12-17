import { describeTimePoint, type BeatTime } from '@storyboard/story-format';

export function hasReadablePoint({ clock, part, until }: BeatTime): boolean {
  return [clock, part, until].some((point) => point !== undefined);
}

export function describeBeatTimeValue(time: BeatTime): string {
  const start: string | undefined = time.clock ?? time.part;
  const point: string = [
    start === undefined ? '' : describeTimePoint(start),
    time.until === undefined ? '' : `~ ${describeTimePoint(time.until)}`,
  ]
    .filter((part) => part.length > 0)
    .join(' ');

  return [`${time.day}일째 ${point}`.trim(), ...(time.note === undefined ? [] : [`덧말 «${time.note}»`])].join(' · ');
}
