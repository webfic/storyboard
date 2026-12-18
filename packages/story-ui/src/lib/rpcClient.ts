import type { DisposableHandle } from '@storyboard/story-contracts';

import { createRequestId } from '#ui/lib/messaging';
import type { IRpcTransport } from '#ui/lib/rpcTransport';

interface RpcResponse<T> {
  readonly type: 'response';
  readonly id: string;
  readonly ok: boolean;
  readonly payload?: T;
  readonly error?: { readonly message: string };
}

export interface CallRpcOptions {
  readonly fallbackErrorMessage?: string;
}

const defaultFallbackErrorMessage: string = '요청을 처리하지 못했습니다.';
const requestProtocolVersion: string = '1.0.0';

export function callRpc<T>(
  transport: IRpcTransport,
  method: string,
  payload: Record<string, unknown>,
  options: CallRpcOptions = {},
): Promise<T> {
  const id: string = createRequestId();

  return new Promise((resolve, reject) => {
    const subscription: DisposableHandle = transport.onMessage((message: unknown): void => {
      const response: RpcResponse<T> | undefined = message as RpcResponse<T> | undefined;
      if (!response || response.type !== 'response' || response.id !== id) {
        return;
      }

      subscription.dispose();

      if (response.ok && response.payload !== undefined) {
        resolve(response.payload);
        return;
      }

      reject(
        new Error(
          response.error?.message ?? options.fallbackErrorMessage ?? defaultFallbackErrorMessage,
        ),
      );
    });

    transport.send({ protocolVersion: requestProtocolVersion, type: 'request', id, method, payload });
  });
}
