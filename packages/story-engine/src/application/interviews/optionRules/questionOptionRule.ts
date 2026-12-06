import type { InterviewQuestionDraft } from '@storyboard/story-ai';

export const minimumQuestionOptions: number = 2;

export interface IQuestionOptionRule {
  isBrokenBy(draft: InterviewQuestionDraft): boolean;
  keepAllowedOptions(draft: InterviewQuestionDraft): InterviewQuestionDraft;
}
