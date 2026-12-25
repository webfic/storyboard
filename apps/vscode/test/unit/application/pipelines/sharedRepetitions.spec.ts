import { describe, expect, it } from 'vitest';

import type { DraftCritiqueIssue } from '@storyboard/story-contracts';
import {
  applyGatheredRewrites,
  numberGatheredParagraphs,
  separateSharedRepetitions,
} from '../../../../../../packages/story-drafts/src/pipeline/sharedRepetitions';

const stairs: string = ['엘리아가 계단을 올랐다.', '등대가 고래처럼 울었다.', '준이 뒤를 따랐다.', '문이 닫혔다.'].join('\n\n');
const lamp: string = ['지훈이 등불을 닦았다.', '“바람이 세네.”'].join('\n\n');
const harbour: string = ['항구에는 안개가 찼다.', '배가 고래처럼 울었다.'].join('\n\n');
const sections: readonly string[] = [stairs, lamp, harbour];

function repetition(excerpt: string, severity: 'high' | 'low' = 'low'): DraftCritiqueIssue {
  return { category: 'repetition', severity, excerpt, comment: '한 곳만 남겨라' };
}

describe('separateSharedRepetitions (#384)', () => {
  it('gathers the paragraphs that hold the repeated words, with the ones beside them', () => {
    const { shared, otherIssues } = separateSharedRepetitions(sections, [repetition('고래처럼')]);

    expect(otherIssues).toEqual([]);
    expect(shared?.issues).toEqual([repetition('고래처럼')]);
    expect(shared?.paragraphs).toEqual([
      { section: 0, paragraph: 1, text: '엘리아가 계단을 올랐다.' },
      { section: 0, paragraph: 2, text: '등대가 고래처럼 울었다.' },
      { section: 0, paragraph: 3, text: '준이 뒤를 따랐다.' },
      { section: 2, paragraph: 1, text: '항구에는 안개가 찼다.' },
      { section: 2, paragraph: 2, text: '배가 고래처럼 울었다.' },
    ]);
    expect(shared?.blockingSections).toEqual([]);
  });

  it('leaves a repetition inside one section, an unlocated one and any other finding to the sections', () => {
    const insideOneSection: DraftCritiqueIssue = repetition('등불을');
    const unlocated: DraftCritiqueIssue = { category: 'repetition', severity: 'low', comment: '같은 말이 잦다' };
    const voice: DraftCritiqueIssue = { ...repetition('고래처럼'), category: 'voice' };

    expect(separateSharedRepetitions(sections, [insideOneSection, unlocated, voice])).toEqual({
      shared: undefined,
      otherIssues: [insideOneSection, unlocated, voice],
    });
  });

  it('names the sections a blocking repetition is in', () => {
    const { shared } = separateSharedRepetitions(sections, [repetition('고래처럼', 'high'), repetition('엘리아가')]);

    expect(shared?.blockingSections).toEqual([0, 2]);
  });
});

describe('numberGatheredParagraphs (#384)', () => {
  it('numbers the paragraphs through and marks where text was skipped', () => {
    const { shared } = separateSharedRepetitions(sections, [repetition('고래처럼')]);

    expect(numberGatheredParagraphs(shared?.paragraphs ?? [])).toEqual({
      numberedParagraphs: [
        '[1] 엘리아가 계단을 올랐다.',
        '[2] 등대가 고래처럼 울었다.',
        '[3] 준이 뒤를 따랐다.',
        '(중략)',
        '[4] 항구에는 안개가 찼다.',
        '[5] 배가 고래처럼 울었다.',
      ].join('\n\n'),
      paragraphCount: 5,
    });
  });

  it('marks the skipped text between two sections whose paragraph numbers happen to follow', () => {
    const { numberedParagraphs } = numberGatheredParagraphs([
      { section: 0, paragraph: 1, text: '등대가 울었다.' },
      { section: 2, paragraph: 2, text: '배가 울었다.' },
    ]);

    expect(numberedParagraphs).toBe('[1] 등대가 울었다.\n\n(중략)\n\n[2] 배가 울었다.');
  });
});

describe('applyGatheredRewrites (#384)', () => {
  it('puts each rewrite into the paragraph of its own section and names only the changed sections', () => {
    const { shared } = separateSharedRepetitions(sections, [repetition('고래처럼')]);

    const rewritten: ReadonlyMap<number, string> = applyGatheredRewrites(sections, shared?.paragraphs ?? [], [
      { paragraph: 5, text: '배가 낮게 울었다.' },
      { paragraph: 9, text: '없는 번호' },
    ]);

    expect([...rewritten]).toEqual([[2, '항구에는 안개가 찼다.\n\n배가 낮게 울었다.']]);
  });
});
