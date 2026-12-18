import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type {
  ILoginCallbackServer,
  LoginCallback,
  LoginCallbackRequest,
} from '@storyboard/story-host';

export class NodeLoginCallbackServer implements ILoginCallbackServer {
  private static readonly LOOPBACK_HOST: string = '127.0.0.1';
  private static readonly ANY_FREE_PORT: number = 0;

  public async listen(request: LoginCallbackRequest): Promise<LoginCallback> {
    const server: Server = createServer();
    let settle: ((query: URLSearchParams) => void) | undefined;
    const query: Promise<URLSearchParams> = new Promise<URLSearchParams>((resolve) => {
      settle = resolve;
    });

    server.on('request', (incoming, response) => {
      const url: URL = new URL(incoming.url ?? '/', `http://${NodeLoginCallbackServer.LOOPBACK_HOST}`);

      if (url.pathname !== request.path) {
        response.writeHead(404).end();
        return;
      }

      const isDenied: boolean = url.searchParams.has('error');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(isDenied ? request.pages.denied : request.pages.accepted);
      settle?.(url.searchParams);
    });

    const port: number = await NodeLoginCallbackServer.listenOnPreferredPort(server, request.preferredPort);

    return { port, query, close: (): void => void server.close() };
  }

  private static listenOnPreferredPort(server: Server, preferredPort: number): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      const tryListen = (candidate: number): void => {
        server.once('error', (error: NodeJS.ErrnoException) => {
          if (error.code === 'EADDRINUSE' && candidate !== NodeLoginCallbackServer.ANY_FREE_PORT) {
            tryListen(NodeLoginCallbackServer.ANY_FREE_PORT);
            return;
          }
          reject(error);
        });
        server.listen(candidate, NodeLoginCallbackServer.LOOPBACK_HOST, () => {
          server.removeAllListeners('error');
          resolve((server.address() as AddressInfo).port);
        });
      };

      tryListen(preferredPort);
    });
  }
}
