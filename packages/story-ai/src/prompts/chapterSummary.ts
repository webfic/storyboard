import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import type { PromptVariantId } from '@storyboard/story-contracts';

export interface ChapterSummaryInput {
  readonly chapterTitle: string;
  readonly body: string;
  readonly leaveOut?: readonly string[];
}

export const ChapterSummaryPrompt: PromptModule<
  [input: ChapterSummaryInput, variant?: PromptVariantId]
> = {
  config: promptTuning('chapterSummary'),
  build(input: ChapterSummaryInput, variant: PromptVariantId = 'generic'): PromptArtifact {
    return renderPrompt('chapterSummary', variant, {
      view: {
        chapterTitle: input.chapterTitle,
        body: input.body,
        hasLeaveOut: (input.leaveOut ?? []).length > 0,
        leaveOutLines: (input.leaveOut ?? []).map((line) => `- ${line}`).join('\n'),
      },
    });
  },
};
