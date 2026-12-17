import {
  BeatTelling,
  describeBeatTime,
  type BeatAside,
  type SceneBeat,
  type SceneBeatDetail,
  type ToldTimetableBeat,
} from '@storyboard/story-format';

export interface BeatWording {
  readonly castName: (ref: string) => string;
  readonly beatTime: (index: number) => string | undefined;
  readonly passageTime: (indexes: readonly number[]) => string | undefined;
}

export interface PromptBeatWording extends BeatWording {
  readonly timetable: readonly ToldTimetableBeat[];
  readonly asides: readonly BeatAside[];
}

export function wordBeatsForPrompt(
  beats: readonly SceneBeat[],
  castName: (ref: string) => string,
  jumpMinutes: number,
): PromptBeatWording {
  const telling: BeatTelling = new BeatTelling(beats, { jumpMinutes });

  return {
    castName,
    beatTime: (index) => telling.tellBeat(index),
    passageTime: (indexes) => telling.tellPassage(indexes),
    timetable: telling.listToldBeats(),
    asides: telling.listAsides(),
  };
}

function describeTimeOf(beat: SceneBeat | undefined): string | undefined {
  const detail: SceneBeatDetail | undefined = typeof beat === 'string' ? undefined : beat;
  return detail?.time === undefined ? undefined : describeBeatTime(detail.time);
}

export function wordBeatsForReader(beats: readonly SceneBeat[], castName: (ref: string) => string): BeatWording {
  return {
    castName,
    beatTime: (index) => describeTimeOf(beats[index]),
    passageTime: (indexes): string | undefined => {
      const times: string[] = [...new Set(indexes.flatMap((index) => describeTimeOf(beats[index]) ?? []))];
      return times.length > 1 ? `${times[0] as string} ~ ${times.at(-1) as string}` : times[0];
    },
  };
}
