import type { TraceCallTag } from '@storyboard/story-contracts';

export const slowReviewCheckMs: number = 180_000;

export interface ReviewCheckCallOptions {
  readonly signal: AbortSignal;
  readonly traceTag?: TraceCallTag;
}

export type SendReviewCheck<Answer> = (options: ReviewCheckCallOptions) => Promise<Answer>;

interface SentReviewCheck<Answer> {
  readonly answer: Promise<Answer>;
  readonly dropping: AbortController;
}

const secondCallTag: TraceCallTag = {
  attempt: 2,
  retryReason: `첫 호출이 ${slowReviewCheckMs / 1000}초 안에 답하지 않아 같은 검사를 한 번 더 보냈습니다`,
};

function sendCheck<Answer>(
  send: SendReviewCheck<Answer>,
  traceTag?: TraceCallTag,
): SentReviewCheck<Answer> {
  const dropping: AbortController = new AbortController();

  return {
    answer: send({ signal: dropping.signal, ...(traceTag === undefined ? {} : { traceTag }) }),
    dropping,
  };
}

async function isStillUnansweredAtLimit(answer: Promise<unknown>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limitReached: Promise<boolean> = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(true), slowReviewCheckMs);
  });

  try {
    return await Promise.race([answer.then(() => false, () => false), limitReached]);
  } finally {
    clearTimeout(timer);
  }
}

async function takeAnswerAndDropOther<Answer>(
  taken: SentReviewCheck<Answer>,
  other: SentReviewCheck<Answer>,
): Promise<Answer> {
  const answer: Answer = await taken.answer;
  other.dropping.abort(new Error('같은 검사의 다른 호출이 먼저 답해 이 호출을 버렸습니다'));
  return answer;
}

export async function sendAgainWhenSlow<Answer>(
  send: SendReviewCheck<Answer>,
  isAnswerStillWanted: () => boolean,
): Promise<Answer> {
  const first: SentReviewCheck<Answer> = sendCheck(send);
  const isSlow: boolean = await isStillUnansweredAtLimit(first.answer);
  if (!isSlow || !isAnswerStillWanted()) {
    return await first.answer;
  }

  const second: SentReviewCheck<Answer> = sendCheck(send, secondCallTag);
  try {
    return await Promise.any([
      takeAnswerAndDropOther(first, second),
      takeAnswerAndDropOther(second, first),
    ]);
  } catch {
    return await first.answer;
  }
}
