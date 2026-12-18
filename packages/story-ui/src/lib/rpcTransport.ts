import type { DisposableHandle } from '@storyboard/story-contracts';

export interface IRpcTransport {
  readonly send: (message: unknown) => void;
  readonly onMessage: (listener: (message: unknown) => void) => DisposableHandle;
}
