import type { ProjectFormat } from '@storyboard/story-format';
import {
  craftContractLines,
  narrativeStyleLines,
  type StyleDirective,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import { renderPrompt } from '#ai/prompts/promptResource';
import { type PromptArtifact, type PromptModule } from '#ai/prompts/types';
import { promptTuning } from '#ai/prompts/promptTuning';

export const GenreFormattingPrompt: PromptModule<
  [dialogue: string, format: ProjectFormat, variant?: PromptVariantId, style?: StyleDirective]
> = {
  config: promptTuning('genreFormatting'),
  build(
    dialogue: string,
    format: ProjectFormat,
    variant: PromptVariantId = 'generic',
    style?: StyleDirective,
  ): PromptArtifact {
    return renderPrompt('genreFormatting', variant, {
      view: {
        dialogue,
        format,
        formatIs: { [format]: true },
        styleLines: [...narrativeStyleLines(style), ...craftContractLines(style?.craftContract)],
      },
    });
  },
};
