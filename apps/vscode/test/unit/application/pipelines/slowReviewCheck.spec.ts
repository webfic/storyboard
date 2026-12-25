import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AiProviderError, type CallLimits } from '@storyboard/story-contracts';
import { ReviseLoop, type ReviseLoopResult } from '@storyboard/story-drafts';
import {
  sendAgainWhenSlow,
  slowReviewCheckMs,
  type ReviewCheckCallOptions,
} from '../../../../../../packages/story-drafts/src/pipeline/slowReviewCheck';
import { answerNoReadableParagraphs } from '../../../stubs/paragraphRevision';

interface HeldCall {
  readonly options: ReviewCheckCallOptions;
  readonly answer: (value: string) => void;
  readonly fail: (error: Error) => void;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sendAgainWhenSlow (#388)', () => {
  function holdCalls(): {
    readonly calls: HeldCall[];
    readonly send: (options: ReviewCheckCallOptions) => Promise<string>;
  } {
    const calls: HeldCall[] = [];
    return {
      calls,
      send: (options) =>
        new Promise<string>((resolve, reject) => {
          calls.push({ options, answer: resolve, fail: reject });
        }),
    };
  }

  it('sends one call when the answer comes in time and leaves no timer', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<string> = sendAgainWhenSlow(send, () => true);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs - 1);
    calls[0]?.answer('제때 온 답');

    expect(await outcome).toBe('제때 온 답');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options.traceTag).toBeUndefined();
    expect(calls[0]?.options.signal.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends the check once more after the limit, uses the first answer and drops the slow call', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<string> = sendAgainWhenSlow(send, () => true);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.options.traceTag).toEqual({
      attempt: 2,
      retryReason: '첫 호출이 180초 안에 답하지 않아 같은 검사를 한 번 더 보냈습니다',
    });
    calls[1]?.answer('둘째 답');

    expect(await outcome).toBe('둘째 답');
    expect((calls[0]?.options.signal.reason as Error).message).toBe(
      '같은 검사의 다른 호출이 먼저 답해 이 호출을 버렸습니다',
    );
    expect(calls[1]?.options.signal.aborted).toBe(false);
  });

  it('drops the second call when the slow one answers after all, and never sends a third', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<string> = sendAgainWhenSlow(send, () => true);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs * 3);
    calls[0]?.answer('늦은 답');

    expect(await outcome).toBe('늦은 답');
    expect(calls).toHaveLength(2);
    expect(calls[0]?.options.signal.aborted).toBe(false);
    expect(calls[1]?.options.signal.aborted).toBe(true);
  });

  it('waits for the other call when one of the two fails', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<string> = sendAgainWhenSlow(send, () => true);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs);
    calls[0]?.fail(new Error('첫 호출 실패'));
    await vi.advanceTimersByTimeAsync(0);
    calls[1]?.answer('둘째 답');

    expect(await outcome).toBe('둘째 답');
  });

  it('reports the failure of the first call when both fail', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<unknown> = sendAgainWhenSlow(send, () => true).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs);
    calls[1]?.fail(new Error('둘째 호출 실패'));
    calls[0]?.fail(new Error('첫 호출 실패'));

    expect(await outcome).toMatchObject({ message: '첫 호출 실패' });
  });

  it('fails at once, as before, when the call fails within the limit', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<unknown> = sendAgainWhenSlow(send, () => true).catch((error: unknown) => error);
    calls[0]?.fail(new Error('첫 호출 실패'));

    expect(await outcome).toMatchObject({ message: '첫 호출 실패' });
    expect(calls).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends nothing more once the answer is no longer wanted', async () => {
    const { calls, send } = holdCalls();

    const outcome: Promise<string> = sendAgainWhenSlow(send, () => false);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs * 2);
    calls[0]?.answer('늦은 답');

    expect(await outcome).toBe('늦은 답');
    expect(calls).toHaveLength(1);
  });
});

describe('ReviseLoop with a stalled check (#388)', () => {
  const body: string = '엘리아가 등대 계단을 올랐다.';
  const loopContext = {
    format: 'novel',
    intent: '',
    beats: [],
    factLines: [],
    castProfileLines: [],
    characterNames: [],
    characterCards: [],
    styleConstraints: [],
    qualityCriteria: [],
    styleDirective: undefined,
    characters: [],
  };

  function createChecks(): {
    readonly checkContinuity: ReturnType<typeof vi.fn>;
    readonly checkConsistency: ReturnType<typeof vi.fn>;
    readonly critiqueDraft: ReturnType<typeof vi.fn>;
  } {
    return {
      checkContinuity: vi.fn(async () => []),
      checkConsistency: vi.fn(async () => []),
      critiqueDraft: vi.fn(async () => []),
    };
  }

  function runLoop(
    checks: ReturnType<typeof createChecks>,
    shouldCancel: () => boolean = () => false,
    callLimits?: CallLimits,
  ): Promise<ReviseLoopResult> {
    return new ReviseLoop({
      aiService: { ...checks, reviseDraftParagraphs: answerNoReadableParagraphs } as never,
      registry: { getTaskProvider: () => 'mock' } as never,
      attribution: { primary: { kind: 'scene', id: '01' } },
      loopContext: loopContext as never,
      body,
      maxIterations: 2,
      reviseScoreThreshold: 0,
      maxCompressionPercent: 50,
      shouldCancel,
      ...(callLimits === undefined ? {} : { callLimits }),
    }).run();
  }

  it('finishes the round with the answer of the second request', async () => {
    const checks = createChecks();
    checks.checkContinuity.mockImplementationOnce(() => new Promise(() => undefined));

    const outcome: Promise<ReviseLoopResult> = runLoop(checks);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs);

    expect((await outcome).passed).toBe(true);
    expect(checks.checkContinuity).toHaveBeenCalledTimes(2);
    expect(checks.checkConsistency).toHaveBeenCalledTimes(1);
    expect(checks.critiqueDraft).toHaveBeenCalledTimes(1);
    const [firstCall, secondCall] = checks.checkContinuity.mock.calls;
    expect(secondCall?.slice(0, 2)).toEqual(firstCall?.slice(0, 2));
    expect(secondCall?.[2]).toMatchObject({ providerId: 'mock', traceTag: { attempt: 2 } });
    expect((firstCall?.[2] as ReviewCheckCallOptions).signal.aborted).toBe(true);
  });

  it('sends no second request after another check has failed the round', async () => {
    const checks = createChecks();
    checks.checkContinuity.mockImplementation(() => new Promise(() => undefined));
    checks.critiqueDraft.mockRejectedValue(
      new AiProviderError('generation-failed', 'mock', '비평 실패'),
    );

    const result: ReviseLoopResult = await runLoop(checks);
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs * 2);

    expect(result.passed).toBe(false);
    expect(checks.checkContinuity).toHaveBeenCalledTimes(1);
  });

  it('sends no second request after the author cancelled', async () => {
    const checks = createChecks();
    let isCancelled: boolean = false;
    checks.checkContinuity.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve([]), slowReviewCheckMs * 2)),
    );

    const outcome: Promise<ReviseLoopResult> = runLoop(checks, () => isCancelled);
    isCancelled = true;
    await vi.advanceTimersByTimeAsync(slowReviewCheckMs * 2);
    await outcome;

    expect(checks.checkContinuity).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['one stage sends one', { stage: 1, providers: {} }],
    ['the provider takes one', { stage: 4, providers: { mock: 1 } }],
  ])('does not count the wait for a turn as a slow answer when %s (#389)', async (_name, callLimits) => {
    const checks = createChecks();
    const answerJustInTime = (): Promise<never[]> =>
      new Promise((resolve) => setTimeout(() => resolve([]), slowReviewCheckMs - 1));
    checks.checkContinuity.mockImplementation(answerJustInTime);
    checks.checkConsistency.mockImplementation(answerJustInTime);

    const outcome: Promise<ReviseLoopResult> = runLoop(checks, () => false, callLimits);
    await vi.advanceTimersByTimeAsync(0);
    expect(checks.checkContinuity).toHaveBeenCalledTimes(1);
    expect(checks.checkConsistency).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(slowReviewCheckMs * 2);
    expect((await outcome).passed).toBe(true);
    expect(checks.checkContinuity).toHaveBeenCalledTimes(1);
    expect(checks.checkConsistency).toHaveBeenCalledTimes(1);
    expect(checks.critiqueDraft).toHaveBeenCalledTimes(1);
  });

  it('sends no waiting check after another one has failed the round (#389)', async () => {
    const checks = createChecks();
    checks.checkContinuity.mockRejectedValue(
      new AiProviderError('generation-failed', 'mock', '검사 실패'),
    );

    const result: ReviseLoopResult = await runLoop(checks, () => false, { stage: 1, providers: {} });

    expect(result.passed).toBe(false);
    expect(checks.checkConsistency).not.toHaveBeenCalled();
    expect(checks.critiqueDraft).not.toHaveBeenCalled();
  });
});
