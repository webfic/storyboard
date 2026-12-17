import {
  describeBeatTime,
  sceneBeatText,
  type BeatRelation,
  type BeatTime,
  type SceneBeat,
  type SceneBeatDetail,
  type TimetableBeat,
} from '@storyboard/story-format';

export interface SceneBeatView extends Omit<SceneBeatDetail, 'time'> {
  readonly time?: string;
  readonly timeValue?: BeatTime;
}

export interface NumberedSceneBeat extends SceneBeatView {
  readonly number: number;
  readonly relation?: BeatRelation;
}

export function viewSceneBeat(beat: SceneBeat): SceneBeatView {
  const { time, ...detail }: SceneBeatDetail = typeof beat === 'string' ? { text: beat } : beat;
  return {
    ...detail,
    text: sceneBeatText(beat),
    ...(time === undefined ? {} : { time: describeBeatTime(time), timeValue: time }),
  };
}

export function viewProposedBeat(beat: SceneBeat): string | SceneBeatView {
  return typeof beat === 'string' ? beat : viewSceneBeat(beat);
}

export function numberSceneBeats(
  beats: readonly SceneBeat[] | undefined,
  timetable: readonly TimetableBeat[],
): NumberedSceneBeat[] {
  return (beats ?? []).map((beat, index) => {
    const position: TimetableBeat | undefined = timetable[index];
    const hasRelation: boolean = position !== undefined && position.relation.kind !== 'unknown';
    return {
      number: index + 1,
      ...viewSceneBeat(beat),
      ...(hasRelation ? { relation: position?.relation } : {}),
    };
  });
}
