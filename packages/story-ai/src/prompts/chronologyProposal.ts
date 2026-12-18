import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';
import { promptTuning } from '#ai/prompts/promptTuning';

export interface ChronologyProposalPromptInput {
  readonly work: readonly string[];
  readonly characters: readonly string[];
  readonly places: readonly string[];
  readonly scenes: readonly string[];
  readonly chronology: readonly string[];
}

export const ChronologyProposalPrompt: PromptModule<
  [input: ChronologyProposalPromptInput, variant?: PromptVariantId]
> = {
  config: promptTuning('chronologyProposal'),
  build(input: ChronologyProposalPromptInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('chronologyProposal', variant, {
      view: {
        work: input.work.join('\n'),
        characters: input.characters.length === 0 ? '(없음)' : input.characters.join('\n'),
        hasPlaces: input.places.length > 0,
        places: input.places.join('\n'),
        scenes: input.scenes.join('\n'),
        chronology: input.chronology.length === 0 ? '(비어 있음)' : input.chronology.join('\n'),
      },
    });
  },
};
