export class CallTurns {
  private readonly waitingCalls: (() => void)[] = [];
  private runningCount: number = 0;

  public constructor(private readonly findMostRunning: () => number) {}

  public async run<Answer>(call: () => Promise<Answer>): Promise<Answer> {
    if (this.hasFreeTurn()) {
      this.runningCount += 1;
    } else {
      await this.waitForTurn();
    }

    try {
      return await call();
    } finally {
      this.passTurnOn();
    }
  }

  public async *runStream<Chunk>(stream: () => AsyncIterable<Chunk>): AsyncIterable<Chunk> {
    if (this.hasFreeTurn()) {
      this.runningCount += 1;
    } else {
      await this.waitForTurn();
    }

    try {
      yield* stream();
    } finally {
      this.passTurnOn();
    }
  }

  private hasFreeTurn(): boolean {
    return this.runningCount < this.findMostRunning();
  }

  private async waitForTurn(): Promise<void> {
    await new Promise<void>((startCall) => {
      this.waitingCalls.push(startCall);
    });
  }

  private passTurnOn(): void {
    this.runningCount -= 1;

    while (this.hasFreeTurn()) {
      const startNextCall: (() => void) | undefined = this.waitingCalls.shift();
      if (startNextCall === undefined) {
        return;
      }

      this.runningCount += 1;
      startNextCall();
    }
  }
}
