import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IRpcChannel } from '@storyboard/story-rpc-host';

import type { WorkerToPageMessage } from '@/shared/hostMessages';

type ScreenListener = (message: unknown) => void | PromiseLike<void>;

export class WorkerRpcChannel implements IRpcChannel {
  private readonly listeners: Set<ScreenListener> = new Set<ScreenListener>();

  public constructor(private readonly postToPage: (message: WorkerToPageMessage) => void) {}

  public readonly postMessage = async (message: unknown): Promise<boolean> => {
    this.postToPage({ channel: 'screen', message });
    return true;
  };

  public readonly onDidReceiveMessage = (listener: ScreenListener): DisposableHandle => {
    this.listeners.add(listener);
    return { dispose: (): void => void this.listeners.delete(listener) };
  };

  public receiveFromPage(message: unknown): void {
    for (const listener of this.listeners) {
      void listener(message);
    }
  }
}
