import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import type { PromptArtifact, PromptModule } from '#ai/prompts/types';

export const StudioCardSeedPrompt: PromptModule<[description: string]> = {
  config: promptTuning('studioCardSeed'),
  build(description: string): PromptArtifact {
    return renderPrompt('studioCardSeed', 'generic', { view: { description } });
  },
};
