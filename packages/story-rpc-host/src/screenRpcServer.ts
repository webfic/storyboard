import { type DisposableHandle, AiProviderError } from '@storyboard/story-contracts';
import { ZodError } from 'zod';

import {
  createStoryboardErrorResponse,
  createStoryboardSuccessResponse,
  parseStoryboardRequestMessage,
  type StoryboardRequestMessage,
  type StoryboardRequestMethod,
  type StoryboardResponsePayload,
} from '@storyboard/story-rpc';

import type { IRpcChannel } from '#rpc-host/rpcChannel';

export type StoryboardRpcHandlers = {
  readonly [M in StoryboardRequestMethod]?: (
    payload: StoryboardRequestMessage<M>['payload'],
    request: StoryboardRequestMessage<M>,
  ) => Promise<StoryboardResponsePayload<M>>;
};

export interface ScreenRpcServerDependencies {
  readonly handlers: StoryboardRpcHandlers;
}

interface ScreenMessageError {
  readonly code: string;
  readonly message: string;
}

export interface ScreenEventMessage {
  readonly type: 'event';
  readonly method: string;
  readonly payload: unknown;
}

const unreadableEnvelopeText: string = 'unknown';
const malformedRequestProtocolVersion: string = '1.0.0';

export class ScreenRpcServer {
  private readonly channels: Set<IRpcChannel> = new Set<IRpcChannel>();

  public constructor(private readonly deps: ScreenRpcServerDependencies) {}

  public attach(channel: IRpcChannel): DisposableHandle {
    this.channels.add(channel);
    const listener: DisposableHandle = channel.onDidReceiveMessage((message) =>
      this.answer(channel, message),
    );

    return {
      dispose: (): void => {
        listener.dispose();
        this.channels.delete(channel);
      },
    };
  }

  public publish(method: string, payload: unknown): void {
    const event: ScreenEventMessage = { type: 'event', method, payload };
    for (const channel of this.channels) {
      void channel.postMessage(event);
    }
  }

  private async answer(channel: IRpcChannel, message: unknown): Promise<void> {
    let request: StoryboardRequestMessage;

    try {
      request = parseStoryboardRequestMessage(message);
    } catch (error) {
      await channel.postMessage(this.createMalformedRequestResponse(message, error));
      return;
    }

    const handler: StoryboardRpcHandlers[StoryboardRequestMethod] = this.deps.handlers[request.method];

    if (!handler) {
      await channel.postMessage(
        createStoryboardErrorResponse(request, {
          code: 'handler-not-found',
          message: `No Storyboard RPC handler registered for ${request.method}.`,
        }),
      );
      return;
    }

    try {
      const payload: StoryboardResponsePayload<StoryboardRequestMethod> = await this.invoke(
        handler,
        request,
      );
      await channel.postMessage(createStoryboardSuccessResponse(request, payload));
    } catch (error) {
      await channel.postMessage(createStoryboardErrorResponse(request, this.toMessageError(error)));
    }
  }

  private async invoke<M extends StoryboardRequestMethod>(
    handler: NonNullable<StoryboardRpcHandlers[M]>,
    request: StoryboardRequestMessage<M>,
  ): Promise<StoryboardResponsePayload<M>> {
    return handler(request.payload, request);
  }

  private createMalformedRequestResponse(message: unknown, error: unknown): unknown {
    return {
      protocolVersion: malformedRequestProtocolVersion,
      type: 'response',
      id: this.readEnvelopeText(message, 'id'),
      method: this.readEnvelopeText(message, 'method'),
      ok: false,
      error: this.toMessageError(error, 'malformed-request'),
    };
  }

  private readEnvelopeText(message: unknown, field: 'id' | 'method'): string {
    const value: unknown =
      typeof message === 'object' && message !== null
        ? (message as Record<string, unknown>)[field]
        : undefined;

    return typeof value === 'string' && value.length > 0 ? value : unreadableEnvelopeText;
  }

  private toMessageError(error: unknown, fallbackCode: string = 'handler-error'): ScreenMessageError {
    if (error instanceof ZodError) {
      return {
        code: 'validation-error',
        message: error.issues.map((issue) => issue.message).join('; '),
      };
    }

    if (error instanceof AiProviderError) {
      return { code: error.code, message: error.message };
    }

    if (error instanceof Error) {
      return { code: fallbackCode, message: error.message };
    }

    return { code: fallbackCode, message: 'Unknown Storyboard RPC error.' };
  }
}
