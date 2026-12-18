import { SqliteWasmDatabaseHost, type OpfsDirectoryHandle } from '@storyboard/story-host-web';

import type { PageToWorkerMessage, WorkerToPageMessage } from '@/shared/hostMessages';
import { MobileEngineHost } from '@/worker/mobileEngineHost';
import { WorkerLogger } from '@/worker/workerLogger';

declare const storyboardMobileVersion: string;

const cacheDatabasePoolName: string = 'storyboard-cache';

async function startEngineHost(): Promise<MobileEngineHost> {
  const root: OpfsDirectoryHandle = (await navigator.storage.getDirectory()) as unknown as OpfsDirectoryHandle;
  return new MobileEngineHost({
    root,
    sqlDatabaseHost: await SqliteWasmDatabaseHost.inOriginPrivateFileSystem(cacheDatabasePoolName),
    logger: new WorkerLogger(),
    generator: `storyboard-mobile@${storyboardMobileVersion}`,
    postToPage: (message: WorkerToPageMessage): void => postMessage(message),
  });
}

const engineHost: Promise<MobileEngineHost> = startEngineHost();

addEventListener('message', (event: MessageEvent<PageToWorkerMessage>): void => {
  void engineHost.then((host: MobileEngineHost) => host.receive(event.data));
});
