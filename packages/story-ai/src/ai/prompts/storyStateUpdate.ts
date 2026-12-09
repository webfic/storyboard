import { renderPrompt } from '#ai/ai/prompts/promptResource';
import { promptTuning } from '#ai/ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/ai/prompts/types';
import { type PromptVariantId } from '@storyboard/story-model';

export interface StoryStateUpdateInput {
  readonly sceneTitle: string;
  readonly draftBody: string;
  readonly previousState?: string;
  readonly characterNames?: readonly string[];
  readonly skeletonFacts?: readonly string[];
}

export const StoryStateUpdatePrompt: PromptModule<
  [input: StoryStateUpdateInput, variant?: PromptVariantId]
> = {
  config: promptTuning('storyStateUpdate'),
  build(input: StoryStateUpdateInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    const characterNames: readonly string[] = input.characterNames ?? [];

    return renderPrompt('storyStateUpdate', variant, {
      view: {
        hasCharacterNames: characterNames.length > 0,
        characterNames: characterNames.join(', '),
        previousState: input.previousState,
        sceneTitle: input.sceneTitle,
        draftBody: input.draftBody,
        hasSkeletonFacts: (input.skeletonFacts ?? []).length > 0,
        skeletonFacts: input.skeletonFacts ?? [],
      },
    });
  },
};
