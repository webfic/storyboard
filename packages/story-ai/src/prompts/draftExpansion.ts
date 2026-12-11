import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface DraftExpansionPromptContext {
  readonly activeCharacter?: string;
  readonly background?: string;
}

export const DraftExpansionPrompt: PromptModule<
  [selection: string, context?: DraftExpansionPromptContext, variant?: PromptVariantId]
> = {
  config: promptTuning('draftExpansion'),
  build(
    selection: string,
    context: DraftExpansionPromptContext = {},
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('draftExpansion', variant, {
      view: {
        activeCharacter: context.activeCharacter,
        background: context.background,
        hasContext: Boolean(context.activeCharacter || context.background),
        selection,
      },
    });
  },
};
