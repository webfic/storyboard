import type { DisposableHandle } from '@storyboard/story-contracts';

export interface IHostProcess {
  readonly hostname: string;
  readonly pid: number;
  isRunning(pid: number): boolean;
  repeatInBackground(intervalMs: number, tick: () => void): DisposableHandle;
}
