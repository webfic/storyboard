import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SceneBeatsPromptInput {
  readonly sceneBody: string;
  readonly summary?: string;
  readonly grounding: readonly string[];
  readonly characterNames: readonly string[];
  readonly beatCount: number;
  readonly fixedTimes?: readonly string[];
}

export const SceneBeatsPrompt: PromptModule<
  [input: SceneBeatsPromptInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneBeats'),
  build(input: SceneBeatsPromptInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    const hasSummary: boolean = input.summary !== undefined && input.summary.trim().length > 0;
    const fixedTimes: string | undefined =
      input.fixedTimes === undefined || input.fixedTimes.length === 0 ? undefined : input.fixedTimes.join('\n');

    return renderPrompt('sceneBeats', variant, {
      view: {
        beatCount: input.beatCount,
        sceneBody: input.sceneBody,
        summary: hasSummary ? input.summary?.trim() : undefined,
        hasCharacterNames: input.characterNames.length > 0,
        characterNames: input.characterNames.join(', '),
        grounding: input.grounding.join('\n'),
        fixedTimes,
        xsMaterial: [input.sceneBody, input.summary, fixedTimes === undefined ? undefined : `[정해진 시각]\n${fixedTimes}`]
          .filter(Boolean)
          .join('\n\n'),
      },
    });
  },
};
