import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';
import { coerceOptionalString, coerceStringList } from '@storyboard/story-format';

export interface BackgroundFactExtraction {
  readonly description: readonly string[];
  readonly senses: readonly string[];
  readonly time?: string;
  readonly weather?: string;
  readonly characterNames: readonly string[];
}

export const BackgroundFactExtractionPrompt: PromptModule<
  [body: string, backgroundName: string, variant?: PromptVariantId]
> = {
  config: promptTuning('backgroundFactExtraction'),
  build(
    body: string,
    backgroundName: string,
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('backgroundFactExtraction', variant, { view: { body, backgroundName } });
  },
};

export function coerceBackgroundFactExtraction(
  value: Record<string, unknown> | null,
): BackgroundFactExtraction {
  if (value === null) {
    return { description: [], senses: [], characterNames: [] };
  }

  return {
    description: coerceStringList(value.description),
    senses: coerceStringList(value.senses),
    characterNames: coerceStringList(value.characterNames),
    ...(coerceOptionalString(value.time) ? { time: coerceOptionalString(value.time) } : {}),
    ...(coerceOptionalString(value.weather)
      ? { weather: coerceOptionalString(value.weather) }
      : {}),
  };
}
