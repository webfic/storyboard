interface SentSkeletonCall {
  readonly priorSkeleton: string;
  readonly answer: Promise<string>;
  readonly dropping: AbortController;
}

const usedAnotherVersionReason: string =
  '앞 조각의 다른 판을 쓰게 되어 미리 보낸 호출을 버렸습니다';

export class SkeletonCallAhead {
  private sent: SentSkeletonCall | undefined;

  public send(priorSkeleton: string, draft: (signal: AbortSignal) => Promise<string>): void {
    const dropping: AbortController = new AbortController();
    const answer: Promise<string> = draft(dropping.signal);
    answer.catch(() => undefined);
    this.sent = { priorSkeleton, answer, dropping };
  }

  public takeAnswerTo(priorSkeleton: string | undefined): Promise<string> | undefined {
    if (this.sent?.priorSkeleton !== priorSkeleton) {
      this.drop(usedAnotherVersionReason);
      return undefined;
    }

    const answer: Promise<string> | undefined = this.sent?.answer;
    this.sent = undefined;
    return answer;
  }

  public drop(reason: string): void {
    this.sent?.dropping.abort(new Error(reason));
    this.sent = undefined;
  }
}
