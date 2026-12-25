import { describe, expect, it } from 'vitest';

import { CallTurns } from '@storyboard/story-ai';

import { RunningCalls } from '../../../stubs/runningCalls';

async function* streamSlowly(running: RunningCalls): AsyncIterable<string> {
  await running.waitFor(2);
  yield '조각';
}

async function readAll(stream: AsyncIterable<string>): Promise<string[]> {
  const chunks: string[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return chunks;
}

describe('CallTurns (#389)', () => {
  it.each([1, 3, 8])('runs at most %i calls at once', async (mostRunning) => {
    const running = new RunningCalls();
    const turns = new CallTurns(() => mostRunning);

    const answers: number[] = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        turns.run(async () => {
          await running.waitFor(2);
          return index;
        }),
      ),
    );

    expect(running.maximumCount).toBe(mostRunning);
    expect(answers).toEqual(Array.from({ length: 12 }, (_, index) => index));
  });

  it('counts a stream as one call until its last chunk', async () => {
    const running = new RunningCalls();
    const turns = new CallTurns(() => 2);

    const answers: string[][] = await Promise.all([
      readAll(turns.runStream(() => streamSlowly(running))),
      readAll(turns.runStream(() => streamSlowly(running))),
      turns.run(async () => {
        await running.waitFor(2);
        return ['호출'];
      }),
    ]);

    expect(running.maximumCount).toBe(2);
    expect(answers).toEqual([['조각'], ['조각'], ['호출']]);
  });

  it('gives the turn back when a call fails or a stream is left early', async () => {
    const running = new RunningCalls();
    const turns = new CallTurns(() => 1);

    await expect(
      turns.run(async () => {
        throw new Error('실패');
      }),
    ).rejects.toThrow('실패');
    for await (const chunk of turns.runStream(() => streamSlowly(running))) {
      expect(chunk).toBe('조각');
      break;
    }

    expect(await turns.run(async () => '다음')).toBe('다음');
  });

  it('follows a limit that is raised while calls wait', async () => {
    const running = new RunningCalls();
    let mostRunning: number = 1;
    const turns = new CallTurns(() => mostRunning);

    const calls: Promise<void>[] = Array.from({ length: 6 }, () =>
      turns.run(async () => await running.waitFor(3)),
    );
    mostRunning = 3;
    await Promise.all(calls);

    expect(running.maximumCount).toBe(3);
  });
});
