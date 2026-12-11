import type { ProjectFormat } from '@storyboard/story-format';
import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export interface DraftCondenseInput {
  readonly body: string;
  readonly format: ProjectFormat;
  readonly targetLength: number;
  readonly intent?: string;
  readonly facts?: readonly string[];
  readonly characterCards?: readonly string[];
}

export const DraftCondensePrompt: PromptModule<
  [input: DraftCondenseInput, variant?: PromptVariantId]
> = {
  config: promptTuning('draftCondense'),
  build(input: DraftCondenseInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('draftCondense', variant, {
      view: {
        targetLength: input.targetLength,
        body: input.body,
        intent: input.intent?.trim() ? input.intent : undefined,
        facts: input.facts && input.facts.length > 0 ? input.facts.join('\n') : undefined,
        characterCards:
          input.characterCards && input.characterCards.length > 0
            ? input.characterCards.join('\n\n')
            : undefined,
      },
    });
  },
};
