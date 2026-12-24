import type { PromptVariantId } from '@storyboard/story-contracts';

import { draftRevisionView, type DraftRevisionInput } from '#ai/prompts/draftRevision';
import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';

export interface DraftParagraphRevisionInput extends Omit<DraftRevisionInput, 'body'> {
  readonly numberedParagraphs: string;
  readonly paragraphCount: number;
}

export const DraftParagraphRevisionPrompt: PromptModule<
  [input: DraftParagraphRevisionInput, variant?: PromptVariantId]
> = {
  config: promptTuning('draftParagraphRevision'),
  build(input: DraftParagraphRevisionInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('draftParagraphRevision', variant, {
      view: draftRevisionView({ ...input, body: input.numberedParagraphs }),
    });
  },
};
