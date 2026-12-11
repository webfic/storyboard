import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export const TraitsExtractionPrompt: PromptModule<
  [script: string, characterName: string, aliases?: readonly string[], variant?: PromptVariantId]
> = {
  config: promptTuning('traitsExtraction'),
  build(
    script: string,
    characterName: string,
    aliases?: readonly string[],
    variant: PromptVariantId = 'generic',
  ): PromptArtifact {
    return renderPrompt('traitsExtraction', variant, {
      view: {
        characterName,
        aliasList:
          aliases && aliases.length > 0
            ? aliases.map((alias) => `"${alias}"`).join(', ')
            : undefined,
        script,
      },
    });
  },
};
