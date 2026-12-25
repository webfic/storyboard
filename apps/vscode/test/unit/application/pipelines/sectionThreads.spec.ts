import { describe, expect, it } from 'vitest';

import { planSectionThreads } from '../../../../../../packages/story-drafts/src/pipeline/sectionThreads';

function sectionsWithBreaksBefore(count: number, breaksBefore: readonly number[]): string[] {
  return Array.from({ length: count }, (_, index) =>
    breaksBefore.includes(index + 1) ? `구간 ${index + 1}\n\n---` : `구간 ${index + 1}`,
  );
}

describe('planSectionThreads', () => {
  it('keeps a scene of three sections or fewer in one thread', () => {
    expect(planSectionThreads(['하나'], 4)).toEqual([[0]]);
    expect(planSectionThreads(['하나', '둘', '셋'], 4)).toEqual([[0, 1, 2]]);
  });

  it('writes fewer threads when fewer calls go together, and never more than three (#389)', () => {
    const sections: string[] = sectionsWithBreaksBefore(9, []);
    const threadCounts: number[] = [1, 2, 3, 4, 8].map(
      (callsTogether) => planSectionThreads(sections, callsTogether).length,
    );

    expect(threadCounts).toEqual([1, 2, 3, 3, 3]);
    expect(planSectionThreads(sections, 1)).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8]]);
  });

  it('writes four or five sections in two threads and longer scenes in three', () => {
    expect(planSectionThreads(sectionsWithBreaksBefore(4, []), 4)).toEqual([[0, 1], [2, 3]]);
    expect(planSectionThreads(sectionsWithBreaksBefore(5, []), 4)).toEqual([[0, 1, 2], [3, 4]]);
    expect(planSectionThreads(sectionsWithBreaksBefore(9, []), 4)).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
    ]);
  });

  it('moves a start by one section to where a new scene opens', () => {
    expect(planSectionThreads(sectionsWithBreaksBefore(9, [1, 2, 5]), 4)).toEqual([
      [0, 1],
      [2, 3, 4],
      [5, 6, 7, 8],
    ]);
    expect(planSectionThreads(sectionsWithBreaksBefore(9, [4, 7]), 4)).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6],
      [7, 8],
    ]);
  });

  it('sees a scene break that opens the section itself', () => {
    const sections: string[] = sectionsWithBreaksBefore(9, []);
    sections[2] = `---\n\n${sections[2]}`;

    expect(planSectionThreads(sections, 4)[1]?.[0]).toBe(2);
  });

  it('covers every section once, in order, with two or more in each thread', () => {
    for (let count: number = 4; count <= 40; count += 1) {
      const everyBreak: number[] = Array.from({ length: count }, (_, index) => index);
      for (const breaks of [[], everyBreak, everyBreak.filter((index) => index % 2 === 0)]) {
        const threads = planSectionThreads(sectionsWithBreaksBefore(count, breaks), 4);

        expect(threads.flat()).toEqual(everyBreak);
        expect(Math.min(...threads.map((thread) => thread.length))).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
