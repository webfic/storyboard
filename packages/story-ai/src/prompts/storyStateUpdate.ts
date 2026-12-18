import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export interface StoryStateConfirmInput {
  readonly beats: readonly string[];
  readonly cardFacts: readonly string[];
  readonly chronology: readonly string[];
  readonly secrets: readonly string[];
  readonly taken: readonly string[];
}

export interface StoryStateUpdateInput {
  readonly sceneTitle: string;
  readonly draftBody: string;
  readonly previousState?: string;
  readonly characterNames?: readonly string[];
  readonly skeletonFacts?: readonly string[];
  readonly confirm?: StoryStateConfirmInput;
}

function confirmView(confirm: StoryStateConfirmInput | undefined): Record<string, unknown> {
  if (confirm === undefined) {
    return { isConfirming: false };
  }
  return {
    isConfirming: true,
    confirmBeats: confirm.beats.length === 0 ? ['(비트 없음)'] : confirm.beats.map((beat, index) => `${index + 1}. ${beat}`),
    hasCardFacts: confirm.cardFacts.length > 0,
    cardFacts: confirm.cardFacts,
    hasChronology: confirm.chronology.length > 0,
    chronologyLines: confirm.chronology,
    hasSecrets: confirm.secrets.length > 0,
    secretLines: confirm.secrets,
    hasTaken: confirm.taken.length > 0,
    takenLines: confirm.taken,
  };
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
        ...confirmView(input.confirm),
      },
    });
  },
};
