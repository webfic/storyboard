import {
  BeatTelling,
  describeBeatTime,
  tellOffscreen,
  type OffscreenTelling,
  type BeatAside,
  type SceneBeat,
  type SceneBeatDetail,
  type ToldTimetableBeat,
} from '@storyboard/story-format';

export interface BeatWording {
  readonly castName: (ref: string) => string;
  readonly beatTime: (index: number) => string | undefined;
  readonly passageTime: (indexes: readonly number[]) => string | undefined;
  readonly offscreenAt?: (index: number) => string[];
}

export interface PromptBeatWording extends BeatWording {
  readonly timetable: readonly ToldTimetableBeat[];
  readonly castNames: Readonly<Record<string, string>>;
  readonly asides: readonly BeatAside[];
  readonly offscreen: OffscreenTelling;
}

export function wordBeatsForPrompt(
  beats: readonly SceneBeat[],
  castName: (ref: string) => string,
  jumpMinutes: number,
): PromptBeatWording {
  const telling: BeatTelling = new BeatTelling(beats, { jumpMinutes });
  const offscreen: OffscreenTelling = tellOffscreen(beats, castName);
  const timetable: readonly ToldTimetableBeat[] = telling.listToldBeats();

  return {
    castName,
    beatTime: (index) => telling.tellBeat(index),
    passageTime: (indexes) => telling.tellPassage(indexes),
    offscreenAt: (index) => offscreen.linesAt(index),
    timetable,
    castNames: nameTimetableCast(timetable, castName),
    asides: telling.listAsides(),
    offscreen,
  };
}

function nameTimetableCast(
  timetable: readonly ToldTimetableBeat[],
  castName: (ref: string) => string,
): Readonly<Record<string, string>> {
  const refs: readonly string[] = [...new Set(timetable.flatMap(({ presences }) => presences.map(({ who }) => who)))];
  return Object.fromEntries(refs.map((ref) => [ref, castName(ref)]).filter(([ref, name]) => name !== ref));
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
