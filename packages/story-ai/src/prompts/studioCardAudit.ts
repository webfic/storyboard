import { renderPrompt } from '#ai/prompts/promptResource';
import { promptTuning } from '#ai/prompts/promptTuning';
import type { PromptArtifact, PromptModule } from '#ai/prompts/types';

export interface StudioCardAuditPromptInput {
  readonly entityLabel: string;
  readonly cardText: string;
  readonly context: string;
}

export const StudioCardAuditPrompt: PromptModule<[input: StudioCardAuditPromptInput]> = {
  config: promptTuning('studioCardAudit'),
  build(input: StudioCardAuditPromptInput): PromptArtifact {
    return renderPrompt('studioCardAudit', 'generic', {
      view: {
        entityLabel: input.entityLabel,
        cardText: input.cardText,
        context: input.context,
      },
    });
  },
};
