import { type Context, createContext, useContext, useEffect } from 'react';

import type { DisposableHandle } from '@storyboard/story-contracts';

import type { IRpcTransport } from '#ui/lib/rpcTransport';

export const ScreenTransportContext: Context<IRpcTransport | null> =
  createContext<IRpcTransport | null>(null);

export function useScreenTransport(): IRpcTransport {
  const transport: IRpcTransport | null = useContext(ScreenTransportContext);

  if (transport === null) {
    throw new Error('A Storyboard screen needs a transport: render it inside StoryboardScreens.');
  }

  return transport;
}

export function useHostMessages(listener: (message: unknown) => void): void {
  const transport: IRpcTransport = useScreenTransport();

  useEffect(() => {
    const subscription: DisposableHandle = transport.onMessage(listener);
    return (): void => subscription.dispose();
  }, [transport, listener]);
}
