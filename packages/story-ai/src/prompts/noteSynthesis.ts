import { pointOfViews } from '@storyboard/story-format';
import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export const NoteSynthesisPrompt: PromptModule<
  [premise: readonly string[], castNames: readonly string[], variant?: PromptVariantId]
> = {
  config: promptTuning('noteSynthesis'),
  build(
    premise: readonly string[],
    castNames: readonly string[],
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('noteSynthesis', variant, {
      view: {
        pointOfViewList: pointOfViews.join(', '),
        premise: premise.map((line) => `- ${line}`).join('\n'),
        hasCast: castNames.length > 0,
        cast: castNames.join(', '),
      },
    });
  },
};
