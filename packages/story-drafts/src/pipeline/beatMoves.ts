import type { SceneBeat } from '@storyboard/story-format';

import { readTime, type ReadTime } from '#drafts/pipeline/sceneBreakPlan';

const minutesPerDay: number = 24 * 60;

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
          ...(beat.time === undefined ? {} : { time: beat.time }),
        },
        cast: beat.cast ?? [],
      },
    ];
  });
}

function measureAbsence(stretch: readonly PlacedBeat[]): Absence {
  const times: ReadTime[] = stretch.map(({ appearance }) => readTime(appearance.time ?? ''));
  const left: number | undefined = times[0]?.minutes;
  const returned: number | undefined = times.at(-1)?.minutes;
  const hasDayChange: boolean = times.slice(1).some((time) => time.isNextDay);

  return {
    skippedBeats: stretch.length - 2,
    hasDayChange,
    minutesBetween:
      left === undefined || returned === undefined || hasDayChange
        ? undefined
        : (returned - left + minutesPerDay) % minutesPerDay,
  };
}

function isLongAbsence(absence: Absence, thresholds: BeatMoveThresholds): boolean {
  return (
    absence.hasDayChange ||
    absence.skippedBeats >= thresholds.minimumSkippedBeats ||
    (absence.minutesBetween ?? 0) >= thresholds.minimumMinutes
  );
}

function findCharacterMoves(
  character: string,
  placed: readonly PlacedBeat[],
  thresholds: BeatMoveThresholds,
): BeatMove[] {
  const positions: number[] = placed.flatMap((beat, index) =>
    beat.cast.includes(character) ? [index] : [],
  );

  return positions.slice(1).flatMap((position, index): BeatMove[] => {
    const stretch: readonly PlacedBeat[] = placed.slice(positions[index], position + 1);
    const { appearance: from } = stretch[0] as PlacedBeat;
    const { appearance: to } = stretch.at(-1) as PlacedBeat;
    const absence: Absence = measureAbsence(stretch);
    const isUnseenMove: boolean = absence.skippedBeats > 0 && from.place !== to.place;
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
    .flatMap((character) => findCharacterMoves(character, placed, thresholds))
    .sort((left, right) => left.from.beat - right.from.beat || left.to.beat - right.to.beat);
}
