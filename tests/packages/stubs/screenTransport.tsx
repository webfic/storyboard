import { render } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';

import type { DisposableHandle } from '@storyboard/story-contracts';

import type { IRpcTransport } from '../../../packages/story-ui/src/lib/rpcTransport';
import { ScreenTransportContext } from '../../../packages/story-ui/src/lib/screenTransport';

export class WindowMessageTransport implements IRpcTransport {
  public constructor(private readonly sent: (message: unknown) => void) {}

  public readonly send = (message: unknown): void => {
    this.sent(message);
  };

  public readonly onMessage = (listener: (message: unknown) => void): DisposableHandle => {
    const forward = (event: MessageEvent): void => listener(event.data);
    window.addEventListener('message', forward);
    return {
      dispose: (): void => window.removeEventListener('message', forward),
    };
  };
}

export function renderOnTransport(
  screenElement: React.ReactElement,
  postMessage: ReturnType<typeof vi.fn> = vi.fn(),
): ReturnType<typeof vi.fn> {
  render(
    <ScreenTransportContext.Provider value={new WindowMessageTransport(postMessage)}>
      {screenElement}
    </ScreenTransportContext.Provider>,
  );
  return postMessage;
}
