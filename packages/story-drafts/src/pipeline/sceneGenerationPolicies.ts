
import { pipelineDefaults } from '#drafts/pipeline/pipelineDefaults';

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
