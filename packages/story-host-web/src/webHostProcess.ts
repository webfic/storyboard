import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IHostProcess } from '@storyboard/story-host';

const browserHostname: string = 'browser';
const largestRandomPid: number = 2_147_483_647;

export class WebHostProcess implements IHostProcess {
  public readonly hostname: string = browserHostname;
  public readonly pid: number = 1 + Math.floor(Math.random() * largestRandomPid);

  public isRunning(pid: number): boolean {
    return pid === this.pid;
  }

  public repeatInBackground(intervalMs: number, tick: () => void): DisposableHandle {
    const timer: ReturnType<typeof setInterval> = setInterval(tick, intervalMs);
    return { dispose: (): void => clearInterval(timer) };
  }
}
