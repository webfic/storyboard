import type { DisposableHandle } from '@storyboard/story-contracts';
import type { IRpcTransport } from '@storyboard/story-ui';

import type {
  HostAnswers,
  HostRequest,
  OpenWorkDescription,
  PageToWorkerMessage,
  WorkerToPageMessage,
} from '@/shared/hostMessages';

export interface WorkerPort {
  postMessage(message: PageToWorkerMessage): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerToPageMessage>) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent<WorkerToPageMessage>) => void): void;
}

interface WaitingAnswer {
  readonly resolve: (answer: unknown) => void;
  readonly reject: (error: Error) => void;
}

export class WorkerConnection implements IRpcTransport {
  private readonly waiting: Map<string, WaitingAnswer> = new Map<string, WaitingAnswer>();
  private readonly workListeners: Set<(work: OpenWorkDescription | null) => void> = new Set();
  private nextRequestNumber: number = 0;

  public constructor(private readonly worker: WorkerPort) {
    worker.addEventListener('message', this.receive);
  }

  public request<K extends HostRequest['kind']>(request: Extract<HostRequest, { kind: K }>): Promise<HostAnswers[K]> {
    this.nextRequestNumber += 1;
    const requestId: string = `host-${this.nextRequestNumber}`;
    return new Promise((resolve, reject) => {
      this.waiting.set(requestId, { resolve: resolve as (answer: unknown) => void, reject });
      this.worker.postMessage({ channel: 'host', requestId, request });
    });
  }

  public onWorkChanged(listener: (work: OpenWorkDescription | null) => void): DisposableHandle {
    this.workListeners.add(listener);
    return { dispose: (): void => void this.workListeners.delete(listener) };
  }

  public readonly send = (message: unknown): void => {
    this.worker.postMessage({ channel: 'screen', message });
  };

  public readonly onMessage = (listener: (message: unknown) => void): DisposableHandle => {
    const receiveScreenMessage = (event: MessageEvent<WorkerToPageMessage>): void => {
      if (event.data.channel === 'screen') {
        listener(event.data.message);
      }
    };
    this.worker.addEventListener('message', receiveScreenMessage);
    return { dispose: (): void => this.worker.removeEventListener('message', receiveScreenMessage) };
  };

  private readonly receive = (event: MessageEvent<WorkerToPageMessage>): void => {
    const message: WorkerToPageMessage = event.data;
    if (message.channel === 'work-changed') {
      for (const listener of this.workListeners) {
        listener(message.work);
      }
      return;
    }
    if (message.channel !== 'host-answer') {
      return;
    }
    const waiting: WaitingAnswer | undefined = this.waiting.get(message.requestId);
    this.waiting.delete(message.requestId);
    if (message.error === undefined) {
      waiting?.resolve(message.answer);
    } else {
      waiting?.reject(new Error(message.error));
    }
  };
}
