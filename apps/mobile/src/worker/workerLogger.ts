import type { IStoryboardLogger } from '@storyboard/story-host';

export class WorkerLogger implements IStoryboardLogger {
  private static readonly PREFIX: string = '[storyboard]';

  public info(message: string): void {
    console.info(WorkerLogger.PREFIX, message);
  }

  public warn(message: string): void {
    console.warn(WorkerLogger.PREFIX, message);
  }

  public error(message: string, error?: unknown): void {
    console.error(WorkerLogger.PREFIX, message, error ?? '');
  }

  public show(): void {
    return;
  }
}
