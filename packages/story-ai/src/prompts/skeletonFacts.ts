import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface SkeletonFactsInput {
  readonly skeleton: string;
  readonly narrativeSource: string;
  readonly castFacts: readonly string[];
}

export const SkeletonFactsPrompt: PromptModule<[input: SkeletonFactsInput, variant?: PromptVariantId]> = {
  config: promptTuning('skeletonFacts'),
  build(input: SkeletonFactsInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('skeletonFacts', variant, {
      view: {
        skeleton: input.skeleton,
        narrativeSource: input.narrativeSource,
        hasCastFacts: input.castFacts.length > 0,
        castFacts: input.castFacts,
      },
    });
  },
};
