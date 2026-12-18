import type { IpcMain, IpcMainEvent, WebContents } from 'electron';

import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IRpcChannel } from '@storyboard/story-rpc-host';

import { screenMessageChannel } from '@/preload/hostChannels';

export class IpcRpcChannel implements IRpcChannel {
  public constructor(
    private readonly ipc: Pick<IpcMain, 'on' | 'removeListener'>,
    private readonly contents: Pick<WebContents, 'send' | 'isDestroyed'>,
  ) {}

  public readonly postMessage = async (message: unknown): Promise<boolean> => {
    if (this.contents.isDestroyed()) {
      return false;
    }
    this.contents.send(screenMessageChannel, message);
    return true;
  };

  public readonly onDidReceiveMessage = (
    listener: (message: unknown) => void | PromiseLike<void>,
  ): DisposableHandle => {
    const receive = (event: IpcMainEvent, message: unknown): void => {
      const isFromThisWindow: boolean = event.sender === this.contents;
      if (isFromThisWindow) {
        void listener(message);
      }
    };
    this.ipc.on(screenMessageChannel, receive);
    return {
      dispose: (): void => {
        this.ipc.removeListener(screenMessageChannel, receive);
      },
    };
  };
}
