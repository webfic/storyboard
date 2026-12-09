import type { InterviewQuestionDraft } from '@storyboard/story-ai';

import { isOptionAddressingAbsentPartner } from '#engine/application/interviews/interviewPresence';
import {
  minimumQuestionOptions,
  type IQuestionOptionRule,
} from '#engine/application/interviews/optionRules/questionOptionRule';
import type { IStoryboardLogger } from '@storyboard/story-host';

export interface PresentPeopleRuleDependencies {
  readonly logger: IStoryboardLogger;
  readonly absentTerms: readonly string[];
}

export class PresentPeopleRule implements IQuestionOptionRule {
  public constructor(private readonly dependencies: PresentPeopleRuleDependencies) {}

  public isBrokenBy(draft: InterviewQuestionDraft): boolean {
    return draft.options.some((option) =>
      isOptionAddressingAbsentPartner(option.text, this.dependencies.absentTerms),
    );
  }

  public keepAllowedOptions(draft: InterviewQuestionDraft): InterviewQuestionDraft {
    const { absentTerms } = this.dependencies;
    const kept: InterviewQuestionDraft['options'] = draft.options.filter(
      (option) => !isOptionAddressingAbsentPartner(option.text, absentTerms),
    );
    if (kept.length >= minimumQuestionOptions) {
      return { ...draft, options: kept };
    }

    this.dependencies.logger.warn(
      `인터뷰 선택지가 이 자리에 없는 사람(${absentTerms.join(', ')})을 부릅니다. 고르기 전에 확인하세요.`,
    );
    return draft;
  }
}
