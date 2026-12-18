import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IRpcTransport } from '@storyboard/story-ui';

import type { StoryboardHostBridge } from '@/renderer/storyboardHost';

export class PreloadRpcTransport implements IRpcTransport {
  public constructor(private readonly host: StoryboardHostBridge) {}

  public readonly send = (message: unknown): void => {
    this.host.send(message);
  };

  public readonly onMessage = (listener: (message: unknown) => void): DisposableHandle => {
    const unsubscribe: () => void = this.host.onMessage(listener);
    return { dispose: unsubscribe };
  };
}
