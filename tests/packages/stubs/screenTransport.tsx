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

export type RpcAnswer = (payload: Record<string, unknown>) => unknown;

export interface SentRequest {
  readonly method: string;
  readonly payload: Record<string, unknown>;
}

export class AnsweringTransport implements IRpcTransport {
  public readonly requests: SentRequest[] = [];
  private readonly listeners: Set<(message: unknown) => void> = new Set();

  public constructor(private readonly answers: Readonly<Record<string, RpcAnswer>>) {}

  public readonly send = (message: unknown): void => {
    const request = message as { type?: string; id: string; method: string; payload: Record<string, unknown> };
    if (request.type !== 'request') {
      return;
    }
    this.requests.push({ method: request.method, payload: request.payload });
    const answer: RpcAnswer | undefined = this.answers[request.method];
    queueMicrotask(async () => {
      try {
        const payload: unknown = answer === undefined ? {} : await answer(request.payload);
        this.deliver({ type: 'response', id: request.id, ok: true, payload });
      } catch (error) {
        this.deliver({ type: 'response', id: request.id, ok: false, error: { message: String(error) } });
      }
    });
  };

  public readonly onMessage = (listener: (message: unknown) => void): DisposableHandle => {
    this.listeners.add(listener);
    return { dispose: (): void => void this.listeners.delete(listener) };
  };

  public publish(method: string, payload: unknown): void {
    this.deliver({ type: 'event', method, payload });
  }

  public countOf(method: string): number {
    return this.requests.filter((request) => request.method === method).length;
  }

  private deliver(message: unknown): void {
    for (const listener of [...this.listeners]) {
      listener(message);
    }
  }
}

export function renderWithTransport(screenElement: React.ReactElement, transport: IRpcTransport): void {
  render(
    <ScreenTransportContext.Provider value={transport}>{screenElement}</ScreenTransportContext.Provider>,
  );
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
