import { describe, expect, it, vi } from 'vitest';

import { CatchphraseRule } from '../../../../../../packages/story-interviews/src/rules/optionRules/catchphraseRule';
import { EarlyAddressTermRule } from '../../../../../../packages/story-interviews/src/rules/optionRules/earlyAddressTermRule';
import { PresentPeopleRule } from '../../../../../../packages/story-interviews/src/rules/optionRules/presentPeopleRule';
import { type IQuestionOptionRule } from '../../../../../../packages/story-interviews/src/rules/optionRules/questionOptionRule';
import { type IStoryboardLogger } from '@storyboard/story-host';
import type { InterviewQuestionDraft } from '@storyboard/story-ai';

function createLogger(): IStoryboardLogger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), show: vi.fn() };
}

function draftWithOptions(...texts: string[]): InterviewQuestionDraft {
  return {
    axisId: 'temper',
    question: '하나는 이때 어떻게 하는가?',
    options: texts.map((text, index) => ({ valueId: `value-${index + 1}`, text })),
  };
}

function optionTexts(draft: InterviewQuestionDraft): string[] {
  return draft.options.map((option) => option.text);
}

describe('PresentPeopleRule', () => {
  it('is broken by an option that calls someone who is not at the beat', () => {
    const rule: IQuestionOptionRule = new PresentPeopleRule({ logger: createLogger(), absentTerms: ['준호', '형님'] });

    expect(rule.isBrokenBy(draftWithOptions('조용히 자리를 뜬다', '형님을 부른다'))).toBe(true);
    expect(rule.isBrokenBy(draftWithOptions('조용히 자리를 뜬다', '창밖을 본다'))).toBe(false);
  });

  it('drops the options that call an absent person while at least two remain', () => {
    const logger: IStoryboardLogger = createLogger();
    const rule: IQuestionOptionRule = new PresentPeopleRule({ logger, absentTerms: ['준호'] });

    const kept: InterviewQuestionDraft = rule.keepAllowedOptions(
      draftWithOptions('준호에게 손짓한다', '조용히 자리를 뜬다', '창밖을 본다'),
    );

    expect(optionTexts(kept)).toEqual(['조용히 자리를 뜬다', '창밖을 본다']);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('keeps the draft as it is and warns when fewer than two options would remain', () => {
    const logger: IStoryboardLogger = createLogger();
    const rule: IQuestionOptionRule = new PresentPeopleRule({ logger, absentTerms: ['준호', '형님'] });
    const draft: InterviewQuestionDraft = draftWithOptions('준호에게 손짓한다', '형님을 부른다', '창밖을 본다');

    expect(rule.keepAllowedOptions(draft)).toBe(draft);
    expect(logger.warn).toHaveBeenCalledWith(
      '인터뷰 선택지가 이 자리에 없는 사람(준호, 형님)을 부릅니다. 고르기 전에 확인하세요.',
    );
  });
});

describe('EarlyAddressTermRule', () => {
  it('is broken by an option that uses an address a later beat coins', () => {
    const rule: IQuestionOptionRule = new EarlyAddressTermRule({ logger: createLogger(), withheldTerms: ['꼬마'] });

    expect(rule.isBrokenBy(draftWithOptions('꼬마라고 부른다', '이름을 부른다'))).toBe(true);
    expect(rule.isBrokenBy(draftWithOptions('이름을 부른다', '말없이 본다'))).toBe(false);
  });

  it('returns the draft itself, even with one option, when no option uses a withheld address', () => {
    const logger: IStoryboardLogger = createLogger();
    const rule: IQuestionOptionRule = new EarlyAddressTermRule({ logger, withheldTerms: ['꼬마'] });
    const draft: InterviewQuestionDraft = draftWithOptions('이름을 부른다');

    expect(rule.keepAllowedOptions(draft)).toBe(draft);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('drops the options that use a withheld address while at least two remain', () => {
    const logger: IStoryboardLogger = createLogger();
    const rule: IQuestionOptionRule = new EarlyAddressTermRule({ logger, withheldTerms: ['꼬마'] });

    const kept: InterviewQuestionDraft = rule.keepAllowedOptions(
      draftWithOptions('꼬마라고 부른다', '이름을 부른다', '말없이 본다'),
    );

    expect(optionTexts(kept)).toEqual(['이름을 부른다', '말없이 본다']);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('keeps the draft as it is and warns when fewer than two options would remain', () => {
    const logger: IStoryboardLogger = createLogger();
    const rule: IQuestionOptionRule = new EarlyAddressTermRule({ logger, withheldTerms: ['꼬마', '대장'] });
    const draft: InterviewQuestionDraft = draftWithOptions('꼬마라고 부른다', '대장이라 부른다', '이름을 부른다');

    expect(rule.keepAllowedOptions(draft)).toBe(draft);
    expect(logger.warn).toHaveBeenCalledWith(
      '인터뷰 선택지가 이 장면의 뒤 비트에서 처음 붙는 호칭(꼬마, 대장)을 앞당겨 씁니다. 고르기 전에 확인하세요.',
    );
  });
});

describe('CatchphraseRule', () => {
  it('is broken only when more than one option uses a catchphrase', () => {
    const rule: IQuestionOptionRule = new CatchphraseRule({ catchphrases: ['됐거든'] });

    expect(rule.isBrokenBy(draftWithOptions('됐거든, 혼자 할게', '고맙다고 한다'))).toBe(false);
    expect(rule.isBrokenBy(draftWithOptions('됐거든, 혼자 할게', '그럼 됐거든', '고맙다고 한다'))).toBe(true);
  });

  it('keeps every option, since asking again is its only remedy', () => {
    const rule: IQuestionOptionRule = new CatchphraseRule({ catchphrases: ['됐거든'] });
    const draft: InterviewQuestionDraft = draftWithOptions('됐거든, 혼자 할게', '그럼 됐거든');

    expect(rule.keepAllowedOptions(draft)).toBe(draft);
  });
});
