import {
  describeBeatTime,
  measureMinutesBetween,
  type BeatTime,
  type SceneBeat,
} from '@storyboard/story-format';

export interface BeatAppearance {
  readonly beat: number;
  readonly place: string;
  readonly time?: string;
}

export interface BeatMove {
  readonly character: string;
  readonly from: BeatAppearance;
  readonly to: BeatAppearance;
  readonly skippedBeats: number;
  readonly minutesBetween?: number;
}

export interface BeatMoveThresholds {
  readonly minimumMinutes: number;
  readonly minimumSkippedBeats: number;
}

interface PlacedBeat {
  readonly appearance: BeatAppearance;
  readonly time: BeatTime | undefined;
  readonly cast: readonly string[];
}

interface Absence {
  readonly skippedBeats: number;
  readonly hasDayChange: boolean;
  readonly minutesBetween: number | undefined;
}

function listPlacedBeats(beats: readonly SceneBeat[]): PlacedBeat[] {
  return beats.flatMap((beat, index): PlacedBeat[] => {
    if (typeof beat === 'string' || beat.place === undefined || (beat.cast ?? []).length === 0) {
      return [];
    }

    return [
      {
        appearance: {
          beat: index + 1,
          place: beat.place,
          ...(beat.time === undefined ? {} : { time: describeBeatTime(beat.time) }),
        },
        time: beat.time,
        cast: beat.cast ?? [],
      },
    ];
  });
}

function measureAbsence(stretch: readonly PlacedBeat[]): Absence {
  const left: BeatTime | undefined = stretch[0]?.time;
  const returned: BeatTime | undefined = stretch.at(-1)?.time;
  const minutes: number | undefined =
    left === undefined || returned === undefined ? undefined : measureMinutesBetween(left, returned);

  return {
    skippedBeats: stretch.length - 2,
    hasDayChange: minutes === undefined && (returned?.day ?? 1) > (left?.day ?? 1),
    minutesBetween: minutes === undefined || minutes < 0 ? undefined : minutes,
  };
}

function isLongAbsence(absence: Absence, thresholds: BeatMoveThresholds): boolean {
  return (
    absence.hasDayChange ||
    absence.skippedBeats >= thresholds.minimumSkippedBeats ||
    (absence.minutesBetween ?? 0) >= thresholds.minimumMinutes
  );
}

function isExplainedOffscreen(beats: readonly SceneBeat[], character: string, from: number, to: number): boolean {
  return beats
    .slice(from, to - 1)
    .some((beat) => typeof beat !== 'string' && (beat.offscreen ?? []).some(({ who }) => who === character));
}

function findCharacterMoves(
  character: string,
  placed: readonly PlacedBeat[],
  thresholds: BeatMoveThresholds,
  beats: readonly SceneBeat[],
): BeatMove[] {
  const positions: number[] = placed.flatMap((beat, index) =>
    beat.cast.includes(character) ? [index] : [],
  );

  return positions.slice(1).flatMap((position, index): BeatMove[] => {
    const stretch: readonly PlacedBeat[] = placed.slice(positions[index], position + 1);
    const { appearance: from } = stretch[0] as PlacedBeat;
    const { appearance: to } = stretch.at(-1) as PlacedBeat;
    const absence: Absence = measureAbsence(stretch);
    const isUnseenMove: boolean =
      absence.skippedBeats > 0 && from.place !== to.place && !isExplainedOffscreen(beats, character, from.beat, to.beat);
    if (!isUnseenMove || !isLongAbsence(absence, thresholds)) {
      return [];
    }

    return [
      {
        character,
        from,
        to,
        skippedBeats: absence.skippedBeats,
        ...(absence.minutesBetween === undefined ? {} : { minutesBetween: absence.minutesBetween }),
      },
    ];
  });
}

export function findMovesToCheck(
  beats: readonly SceneBeat[] | undefined,
  thresholds: BeatMoveThresholds,
): BeatMove[] {
  const placed: PlacedBeat[] = listPlacedBeats(beats ?? []);
  const characters: string[] = [...new Set(placed.flatMap((beat) => beat.cast))];

  return characters
    .flatMap((character) => findCharacterMoves(character, placed, thresholds, beats ?? []))
    .sort((left, right) => left.from.beat - right.from.beat || left.to.beat - right.to.beat);
}
