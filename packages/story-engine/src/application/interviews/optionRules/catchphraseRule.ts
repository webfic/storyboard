import type { InterviewQuestionDraft } from '@storyboard/story-ai';

import type { IQuestionOptionRule } from '#engine/application/interviews/optionRules/questionOptionRule';
import { countCatchphrases } from '#engine/pipeline/catchphrases';

const catchphraseOptionLimit: number = 1;

export interface CatchphraseRuleDependencies {
  readonly catchphrases: readonly string[];
}

export class CatchphraseRule implements IQuestionOptionRule {
  public constructor(private readonly dependencies: CatchphraseRuleDependencies) {}

  public isBrokenBy(draft: InterviewQuestionDraft): boolean {
    const optionsWithCatchphrase: number = draft.options.filter(
      (option) => countCatchphrases(option.text, this.dependencies.catchphrases).length > 0,
    ).length;

    return optionsWithCatchphrase > catchphraseOptionLimit;
  }

  public keepAllowedOptions(draft: InterviewQuestionDraft): InterviewQuestionDraft {
    return draft;
  }
}
