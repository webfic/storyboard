export class RunningCalls {
  public maximumCount = 0;
  private count = 0;

  public async waitFor(delayMs: number): Promise<void> {
    this.count += 1;
    this.maximumCount = Math.max(this.maximumCount, this.count);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    this.count -= 1;
  }
}
