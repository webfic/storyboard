import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SceneOffscreenPromptInput {
  readonly characterNames: readonly string[];
  readonly placeNames: readonly string[];
  readonly beats: readonly string[];
  readonly gaps: readonly string[];
  readonly knownEvents: readonly string[];
}

export const SceneOffscreenPrompt: PromptModule<
  [input: SceneOffscreenPromptInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneOffscreen'),
  build(input: SceneOffscreenPromptInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('sceneOffscreen', variant, {
      view: {
        characterNames: input.characterNames.join(', '),
        hasPlaceNames: input.placeNames.length > 0,
        placeNames: input.placeNames.join(', '),
        beats: input.beats.join('\n'),
        gaps: input.gaps.join('\n'),
        hasKnownEvents: input.knownEvents.length > 0,
        knownEvents: input.knownEvents.join('\n'),
      },
    });
  },
};
