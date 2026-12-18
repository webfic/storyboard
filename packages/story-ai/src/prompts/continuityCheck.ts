import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export const ContinuityCheckPrompt: PromptModule<
  [
    body: string,
    facts: readonly string[],
    variant?: PromptVariantId,
    hasSceneMarkers?: boolean,
    secrets?: readonly string[],
  ]
> = {
  config: promptTuning('continuityCheck'),
  build(
    body: string,
    facts: readonly string[],
    variant: PromptVariantId = 'generic',
    hasSceneMarkers: boolean = false,
    secrets: readonly string[] = [],
  ): PromptArtifact {
    return renderPrompt('continuityCheck', variant, {
      view: {
        body,
        facts: facts.join('\n'),
        hasSceneMarkers,
        hasSecrets: secrets.length > 0,
        secrets: secrets.map((line, index) => `${index + 1}. ${line}`).join('\n'),
      },
    });
  },
};
