import type { Background } from '@storyboard/story-format';
import { listBackgroundFactLines, type PromptVariantId } from '@storyboard/story-contracts';
import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';

export const BackgroundFactConflictsPrompt: PromptModule<
  [background: Background, variant?: PromptVariantId]
> = {
  config: promptTuning('backgroundFactConflicts'),
  build(background: Background, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('backgroundFactConflicts', variant, {
      view: { name: background.name, lines: listBackgroundFactLines(background) },
    });
  },
};
