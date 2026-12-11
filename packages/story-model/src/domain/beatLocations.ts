import type { BeatLocation } from '#model/contracts/beatLocation';

export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

export function spanOfBeats(
  beatNumbers: readonly number[] | undefined,
  locations: readonly BeatLocation[],
): TextSpan | undefined {
  if (beatNumbers === undefined || beatNumbers.length === 0) {
    return undefined;
  }

  const spans: TextSpan[] = [];
  for (const beatNumber of beatNumbers) {
    const location: BeatLocation | undefined = locations.find((candidate) => candidate.beat === beatNumber);
    if (location === undefined || !location.isLocated) {
      return undefined;
    }
    spans.push(location);
  }

  return {
    start: Math.min(...spans.map((span) => span.start)),
    end: Math.max(...spans.map((span) => span.end)),
  };
}

export function addBeatSpansToWarnings<W extends { readonly beatNumbers?: readonly number[] }>(
  warnings: readonly W[],
  locations: readonly BeatLocation[] | undefined,
): readonly (W & { readonly start?: number; readonly end?: number })[] {
  if (locations === undefined) {
    return warnings;
  }

  return warnings.map((warning) => {
    const span: TextSpan | undefined = spanOfBeats(warning.beatNumbers, locations);
    return span === undefined ? warning : { ...warning, start: span.start, end: span.end };
  });
}
