import { describe, expect, it } from 'vitest';

import { asksForLittleNarration } from '../../../../../../packages/story-drafts/src/pipeline/leanNarration';

describe('asksForLittleNarration (#403)', () => {
  it.each([
    '전화 통화 한 통, 지문은 최소. 화자가 늘 분간되는가',
    '지문을 최대한 줄여 말다툼의 속도를 살린다',
    '서술 없이 두 사람이 주고받는다',
    '묘사는 거의 없이 등대의 무전만 오간다',
    '대사 위주로 끌고 간다',
    '대화로만 이별을 보인다',
  ])('finds the request in «%s»', (purpose) => {
    expect(asksForLittleNarration({ purpose })).toBe(true);
  });

  it.each([
    '두 사람의 첫 사적 대화로 경계의 틈을 낸다',
    '긴 묘사로 등대의 겨울을 보인다',
    '지문을 줄이지 말고 천천히 보여 준다',
    '설명 없이 떠난 준을 엘리아가 이해한다',
    '대사 한 줄이 두 사람의 거리를 정한다',
  ])('leaves «%s» alone', (purpose) => {
    expect(asksForLittleNarration({ purpose })).toBe(false);
  });

  it('answers no for a scene without a purpose', () => {
    expect(asksForLittleNarration({})).toBe(false);
    expect(asksForLittleNarration(undefined)).toBe(false);
  });
});
