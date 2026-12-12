export function planSceneBeatCount(
  targetLength: number | undefined,
  charsPerBeat: number,
  minBeats: number,
): number {
  if (targetLength === undefined || targetLength <= 0) {
    return minBeats;
  }

  return Math.max(minBeats, Math.ceil(targetLength / charsPerBeat));
}
