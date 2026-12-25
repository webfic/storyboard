import { endsWithSceneBreak } from '#drafts/pipeline/sceneBreakPlan';
import { SCENE_BREAK_LINE } from '#drafts/pipeline/sectionPlanning';

const maximumThreadCount: number = 3;
const minimumSectionsPerThread: number = 2;

function startsWithSceneBreak(section: string): boolean {
  return section.trimStart().split('\n')[0]?.trim() === SCENE_BREAK_LINE;
}

function opensNewScene(sections: readonly string[], index: number): boolean {
  return endsWithSceneBreak(sections[index - 1] ?? '') || startsWithSceneBreak(sections[index] ?? '');
}

function planThreadStarts(sections: readonly string[], threadCount: number): number[] {
  const starts: number[] = [0];

  for (let thread: number = 1; thread < threadCount; thread += 1) {
    const evenStart: number = Math.round((thread * sections.length) / threadCount);
    const earliest: number = (starts.at(-1) ?? 0) + minimumSectionsPerThread;
    const latest: number = sections.length - (threadCount - thread) * minimumSectionsPerThread;
    const candidates: number[] = [evenStart, evenStart - 1, evenStart + 1].filter(
      (start) => start >= earliest && start <= latest,
    );
    starts.push(
      candidates.find((start) => opensNewScene(sections, start)) ?? candidates[0] ?? earliest,
    );
  }

  return starts;
}

export function planSectionThreads(
  sections: readonly string[],
  callsTogether: number,
): readonly (readonly number[])[] {
  const threadCount: number = Math.max(
    1,
    Math.min(
      maximumThreadCount,
      callsTogether,
      Math.floor(sections.length / minimumSectionsPerThread),
    ),
  );
  const starts: number[] = planThreadStarts(sections, threadCount);

  return starts.map((start, thread) => {
    const end: number = starts[thread + 1] ?? sections.length;
    return Array.from({ length: end - start }, (_, offset) => start + offset);
  });
}
