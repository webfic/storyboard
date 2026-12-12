import type { SituationWithCharacters } from '@storyboard/story-ai';

import { pipelineDefaults } from '#drafts/pipeline/pipelineDefaults';

export function mergeSituationsToSourceBlockLimit(
  items: readonly SituationWithCharacters[],
  sourceBody: string,
): SituationWithCharacters[] {
  const blocks: string[] = sourceBody
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  if (blocks.length < 2) {
    return [...items];
  }

  const limit: number = Math.max(1, blocks.length);
  const merged: SituationWithCharacters[] = [...items];

  while (merged.length > limit) {
    let mergeIndex: number = 0;
    let smallestLength: number = Number.POSITIVE_INFINITY;

    for (let index: number = 0; index < merged.length - 1; index += 1) {
      const first: SituationWithCharacters | undefined = merged[index];
      const second: SituationWithCharacters | undefined = merged[index + 1];
      if (!first || !second) {
        continue;
      }

      const length: number = first.situation.length + second.situation.length;
      if (length < smallestLength) {
        smallestLength = length;
        mergeIndex = index;
      }
    }

    const first: SituationWithCharacters | undefined = merged[mergeIndex];
    const second: SituationWithCharacters | undefined = merged[mergeIndex + 1];
    if (!first || !second) {
      break;
    }

    merged.splice(mergeIndex, 2, {
      situation: `${first.situation}\n${second.situation}`,
      characters: [...new Set([...first.characters, ...second.characters])],
    });
  }

  return merged;
}

const MAX_SCENE_BREAK_NEWLINE_COUNT: number = pipelineDefaults.context.maxSceneBreakNewlines;

export function resolveSceneBreakJoiner(rawSeparator: string | undefined): string | undefined {
  const separator: string | undefined = rawSeparator?.trim();

  if (!separator) {
    return undefined;
  }

  if (/^\d+$/.test(separator)) {
    const newlineCount: number = Math.min(Number.parseInt(separator, 10), MAX_SCENE_BREAK_NEWLINE_COUNT);
    return newlineCount > 0 ? '\n'.repeat(newlineCount) : undefined;
  }

  return `\n\n${separator}\n\n`;
}


export function condensePreviousContext(
  previousContext: string | undefined,
  enabled: boolean,
  maxChars: number = pipelineDefaults.context.condensedMaxChars,
): string | undefined {
  if (!previousContext) {
    return undefined;
  }

  if (!enabled) {
    return previousContext;
  }

  if (previousContext.length <= maxChars) {
    return previousContext;
  }

  const condensed: string = previousContext
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');

  return condensed.length <= maxChars
    ? condensed
    : condensed.slice(-maxChars);
}
