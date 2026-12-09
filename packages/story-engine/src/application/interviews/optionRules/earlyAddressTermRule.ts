import type { InterviewQuestionDraft } from '@storyboard/story-ai';

import {
  minimumQuestionOptions,
  type IQuestionOptionRule,
} from '#engine/application/interviews/optionRules/questionOptionRule';
import type { IStoryboardLogger } from '@storyboard/story-host';

function isOptionUsingTerm(optionText: string, terms: readonly string[]): boolean {
  return terms.some((term) => optionText.includes(term));
}

export interface EarlyAddressTermRuleDependencies {
  readonly logger: IStoryboardLogger;
  readonly withheldTerms: readonly string[];
}

export class EarlyAddressTermRule implements IQuestionOptionRule {
  public constructor(private readonly dependencies: EarlyAddressTermRuleDependencies) {}

  public isBrokenBy(draft: InterviewQuestionDraft): boolean {
    return draft.options.some((option) => isOptionUsingTerm(option.text, this.dependencies.withheldTerms));
  }

  public keepAllowedOptions(draft: InterviewQuestionDraft): InterviewQuestionDraft {
    const { withheldTerms } = this.dependencies;
    const kept: InterviewQuestionDraft['options'] = draft.options.filter(
      (option) => !isOptionUsingTerm(option.text, withheldTerms),
    );
    if (kept.length === draft.options.length) {
      return draft;
    }
    if (kept.length >= minimumQuestionOptions) {
      return { ...draft, options: kept };
    }

    this.dependencies.logger.warn(
      `인터뷰 선택지가 이 장면의 뒤 비트에서 처음 붙는 호칭(${withheldTerms.join(', ')})을 앞당겨 씁니다. 고르기 전에 확인하세요.`,
    );
    return draft;
  }
}
