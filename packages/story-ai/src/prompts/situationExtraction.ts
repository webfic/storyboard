import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export const SituationExtractionPrompt: PromptModule<[input: string, variant?: PromptVariantId]> = {
  config: promptTuning('situationExtraction'),
  build(input: string, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('situationExtraction', variant, { view: { input } });
  },
};
