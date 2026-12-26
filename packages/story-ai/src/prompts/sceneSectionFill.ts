import type { PromptVariantId } from '@storyboard/story-contracts';

import { renderPrompt, type RenderPromptOptions } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import {
  describeNumberedSection,
  type SceneSectionParagraphFixInput,
} from '#ai/prompts/sceneSectionParagraphFix';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';

export interface SceneSectionFillInput extends SceneSectionParagraphFixInput {
  readonly missingLength: number;
}

export const SceneSectionFillPrompt: PromptModule<
  [input: SceneSectionFillInput, variant?: PromptVariantId]
> = {
  config: promptTuning('sceneSectionFill'),
  build(input: SceneSectionFillInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    const { view, partials }: RenderPromptOptions = describeNumberedSection(input);

    return renderPrompt('sceneSectionFill', variant, {
      view: { ...view, missingLength: input.missingLength.toLocaleString() },
      partials,
    });
  },
};
