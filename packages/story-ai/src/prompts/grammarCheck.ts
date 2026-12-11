import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export const GrammarCheckPrompt: PromptModule<[body: string, variant?: PromptVariantId]> = {
  config: promptTuning('grammarCheck'),
  build(body: string, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('grammarCheck', variant, { view: { body } });
  },
};
