import { describe, expect, it } from 'vitest';

import {
  runCallsTogether,
  runCallsTogetherAfterFirst,
} from '../../../../../../packages/story-drafts/src/pipeline/parallelCalls';
import { RunningCalls } from '../../../stubs/runningCalls';

describe('runCallsTogether (#374)', () => {
  it.each([1, 2, 4])(
    'runs at most %i calls at a time and keeps the answers in item order',
    async (callsTogether) => {
      const running = new RunningCalls();
      const delaysMs = [12, 2, 8, 1, 4, 1];

      const answers = await runCallsTogether(delaysMs, callsTogether, async (delayMs, index) => {
        await running.waitFor(delayMs);
        return `답 ${index}`;
      });

      expect(running.maximumCount).toBe(callsTogether);
      expect(answers).toEqual(['답 0', '답 1', '답 2', '답 3', '답 4', '답 5']);
    },
  );

  it('starts nothing after a failure, waits for the running calls, then throws the first failure', async () => {
    const running = new RunningCalls();
    const started: number[] = [];
    const finished: number[] = [];

    const outcome = runCallsTogether([0, 1, 2, 3, 4, 5], 4, async (item) => {
      started.push(item);
      await running.waitFor(item === 1 ? 1 : 10);
      if (item === 1) {
        throw new Error('첫 실패');
      }
      finished.push(item);
    });

    await expect(outcome).rejects.toThrow('첫 실패');
    expect(started).toEqual([0, 1, 2, 3]);
    expect(finished).toEqual([0, 2, 3]);
  });

  it('answers an empty list without a call', async () => {
    expect(await runCallsTogether([], 4, async () => '답')).toEqual([]);
  });
});

describe('runCallsTogetherAfterFirst (#374)', () => {
  it('finishes the first call before it starts the others', async () => {
    const running = new RunningCalls();
    const steps: string[] = [];

    const answers = await runCallsTogetherAfterFirst(['가', '나', '다'], 4, async (item, index) => {
      steps.push(`${item} 시작`);
      await running.waitFor(3);
      steps.push(`${item} 끝`);
      return index;
    });

    expect(steps.slice(0, 4)).toEqual(['가 시작', '가 끝', '나 시작', '다 시작']);
    expect(answers).toEqual([0, 1, 2]);
  });
});
