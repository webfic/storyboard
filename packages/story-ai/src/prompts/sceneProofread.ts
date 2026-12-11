import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SceneProofreadInput {
  readonly text: string;
  readonly suspects: readonly string[];
}

export const SceneProofreadPrompt: PromptModule<
  [input: SceneProofreadInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneProofread'),
  build(input: SceneProofreadInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('sceneProofread', variant, {
      view: {
        hasSuspects: input.suspects.length > 0,
        suspects: input.suspects,
        text: input.text,
      },
    });
  },
};
