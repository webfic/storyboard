import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface InlineCompletionPromptContext {
  readonly activeCharacter?: string;
  readonly background?: string;
  readonly sceneIntent?: string;
}

export const InlineCompletionPrompt: PromptModule<
  [prefix: string, context?: InlineCompletionPromptContext, variant?: PromptVariantId]
> = {
  config: promptTuning('inlineCompletion'),
  build(
    prefix: string,
    context: InlineCompletionPromptContext = {},
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('inlineCompletion', variant, {
      view: {
        sceneIntent: context.sceneIntent,
        activeCharacter: context.activeCharacter,
        background: context.background,
        hasContext: Boolean(context.activeCharacter || context.background),
        prefix,
      },
    });
  },
};
