import { hostname } from 'node:os';

import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IHostProcess } from '@storyboard/story-host';

export class NodeHostProcess implements IHostProcess {
  private static readonly ERROR_CODE_OF_PROCESS_WITHOUT_PERMISSION: string = 'EPERM';

  public readonly hostname: string = hostname();
  public readonly pid: number = process.pid;

  public isRunning(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    } catch (error: unknown) {
      const code: unknown = (error as NodeJS.ErrnoException).code;
      return code === NodeHostProcess.ERROR_CODE_OF_PROCESS_WITHOUT_PERMISSION;
    }
  }

  public repeatInBackground(intervalMs: number, tick: () => void): DisposableHandle {
    const timer: NodeJS.Timeout = setInterval(tick, intervalMs);
    timer.unref();
    return { dispose: (): void => clearInterval(timer) };
  }
}
