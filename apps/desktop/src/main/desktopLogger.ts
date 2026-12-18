import type { IStoryboardLogger } from '@storyboard/story-host';

export class DesktopLogger implements IStoryboardLogger {
  public info(message: string): void {
    console.log(message);
  }

  public warn(message: string): void {
    console.warn(message);
  }

  public error(message: string, error?: unknown): void {
    console.error(message, ...(error === undefined ? [] : [error]));
  }

  public show(): void {}
}
