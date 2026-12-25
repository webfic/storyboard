import { describe, expect, it } from 'vitest';

import type { ContinuityIssueLike } from '@storyboard/story-contracts';
import {
  restoreNewContradictions,
  type SectionRewrite,
} from '../../../../../../packages/story-drafts/src/pipeline/newContradictions';
import { listParagraphChanges } from '../../../../../../packages/story-drafts/src/pipeline/paragraphChanges';

describe('listParagraphChanges (#384)', () => {
  const before: string = ['하나.', '“응.”', '둘.', '“응.”', '셋.'].join('\n\n');

  it('finds nothing in the same text', () => {
    expect(listParagraphChanges(before, before)).toEqual([]);
  });

  it('gives the place of a changed paragraph among repeated ones', () => {
    const after: string = before.replace('둘.', '둘을 고쳤다.');

    const changes = listParagraphChanges(before, after);

    expect(changes.map((change) => [change.before, change.after])).toEqual([['둘.', '둘을 고쳤다.']]);
    expect(after.slice(changes[0]?.afterStart, changes[0]?.afterEnd)).toBe('둘을 고쳤다.');
  });

  it('takes neighbouring changes as one and leaves added or removed paragraphs out', () => {
    const joined: string = before.replace('둘.\n\n“응.”', '둘을 고쳤다.\n\n“아니.”');
    const removed: string = before.replace('둘.\n\n', '');
    const added: string = `${before}\n\n넷.`;

    expect(listParagraphChanges(before, joined).map((change) => [change.before, change.after])).toEqual([
      ['둘.\n\n“응.”', '둘을 고쳤다.\n\n“아니.”'],
    ]);
    expect(listParagraphChanges(before, removed)).toEqual([]);
    expect(listParagraphChanges(before, added)).toEqual([]);
  });
});

describe('restoreNewContradictions (#384)', () => {
  const stairs: string = '엘리아가 계단을 올랐다.\n\n일지는 책상 위에 있었다.';
  const lamp: string = '지훈이 등불을 닦았다.\n\n준은 말이 없었다.';
  const newStairs: string = stairs.replace('일지는 책상 위에 있었다.', '봄의 일지는 일곱째 권이었다.');
  const newLamp: string = lamp.replace('준은 말이 없었다.', '준은 처음으로 웃었다.');

  function rewriteOf(blockingSections: readonly number[] = []): SectionRewrite {
    return {
      before: [stairs, lamp],
      after: { sections: [newStairs, newLamp], separators: ['\n---\n\n'] },
      blockingSections: new Set(blockingSections),
    };
  }

  function contradiction(original: string, reason: string = '함께 참일 수 없다', severity: 'high' | 'low' = 'high'): ContinuityIssueLike {
    return { original, reason, severity };
  }

  it('puts back only the paragraph that wrote the contradiction', () => {
    const issue: ContinuityIssueLike = contradiction('준은 처음으로 웃었다');

    const restoration = restoreNewContradictions(rewriteOf(), [issue]);

    expect(restoration.body).toBe(`${newStairs}\n---\n\n${lamp}`);
    expect(restoration.restored.map((change) => change.section)).toEqual([1]);
    expect(restoration.remainingIssues).toEqual([]);
  });

  it('finds the new text in the passage the reason quotes when the place to fix is old text', () => {
    const issue: ContinuityIssueLike = contradiction(
      '지훈이 등불을 닦았다',
      '«봄의 일지는 일곱째 권이었다»와 함께 참일 수 없다',
    );

    expect(restoreNewContradictions(rewriteOf(), [issue]).body).toBe(`${stairs}\n---\n\n${newLamp}`);
  });

  it('keeps the rewrite when it was made for a blocking finding', () => {
    const issue: ContinuityIssueLike = contradiction('준은 처음으로 웃었다');

    const restoration = restoreNewContradictions(rewriteOf([1]), [issue]);

    expect(restoration.restored).toEqual([]);
    expect(restoration.remainingIssues).toEqual([issue]);
    expect(restoration.body).toBe(`${newStairs}\n---\n\n${newLamp}`);
  });

  it.each([
    ['a low finding', contradiction('준은 처음으로 웃었다', '이유', 'low')],
    ['old text', contradiction('지훈이 등불을 닦았다')],
    ['a quote too short to place', contradiction('처음으로', '«웃었다»와 다르다')],
  ])('restores nothing for %s', (_, issue) => {
    const restoration = restoreNewContradictions(rewriteOf(), [issue]);

    expect(restoration.restored).toEqual([]);
    expect(restoration.remainingIssues).toEqual([issue]);
  });

  it('restores nothing when the same words also stand elsewhere in the draft', () => {
    const twice: SectionRewrite = {
      before: [stairs, lamp],
      after: { sections: [`${newLamp}\n\n끝.`, newLamp], separators: ['\n---\n\n'] },
      blockingSections: new Set<number>(),
    };

    expect(restoreNewContradictions(twice, [contradiction('준은 처음으로 웃었다')]).restored).toEqual([]);
  });

  it('restores nothing when the rewritten paragraph already said it before', () => {
    const before: string = '일지는 책상 위에 있었다. 바람이 불었다.';
    const rewrite: SectionRewrite = {
      before: [before],
      after: { sections: [before.replace('바람이 불었다.', '비가 왔다.')], separators: [] },
      blockingSections: new Set<number>(),
    };

    expect(restoreNewContradictions(rewrite, [contradiction('일지는 책상 위에 있었다')]).restored).toEqual([]);
  });

  it('restores two paragraphs of one section and one paragraph only once', () => {
    const before: string = '엘리아가 계단을 올랐다.\n\n바람이 불었다.\n\n일지는 책상 위에 있었다.';
    const after: string = '엘리아가 계단을 뛰어 내려갔다.\n\n바람이 불었다.\n\n봄의 일지는 일곱째 권이었다.';

    const restoration = restoreNewContradictions(
      { before: [before], after: { sections: [after], separators: [] }, blockingSections: new Set<number>() },
      [
        contradiction('엘리아가 계단을 뛰어 내려갔다'),
        contradiction('봄의 일지는 일곱째 권이었다'),
        contradiction('봄의 일지는 일곱째 권', '다른 이유'),
      ],
    );

    expect(restoration.body).toBe(before);
    expect(restoration.restored).toHaveLength(2);
    expect(restoration.remainingIssues).toEqual([]);
  });
});
