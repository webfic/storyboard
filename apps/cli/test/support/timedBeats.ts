import { readBeatTime, type BeatTime, type SceneBeat, type SceneBeatDetail } from '@storyboard/story-format';

export type WrittenBeat = string | (Omit<SceneBeatDetail, 'time'> & { readonly time?: string });

export function at(text: string, previous?: BeatTime): BeatTime {
  return readBeatTime(text, { from: 'author', ...(previous === undefined ? {} : { previous }) });
}

export function timedBeats(beats: readonly WrittenBeat[]): SceneBeat[] {
  let previous: BeatTime | undefined;

  return beats.map((beat): SceneBeat => {
    if (typeof beat === 'string') {
      return beat;
    }

    const { time, ...rest } = beat;
    if (time === undefined) {
      return rest;
    }

    previous = at(time, previous);
    return { ...rest, time: previous };
  });
}
