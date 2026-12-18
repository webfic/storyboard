import type { DisposableHandle } from '@storyboard/story-contracts';

export interface IRpcChannel {
  readonly postMessage: (message: unknown) => PromiseLike<boolean>;
  readonly onDidReceiveMessage: (
    listener: (message: unknown) => void | PromiseLike<void>,
  ) => DisposableHandle;
}
