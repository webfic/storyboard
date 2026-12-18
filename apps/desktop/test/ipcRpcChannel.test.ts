import { describe, expect, it } from 'vitest';

import { IpcRpcChannel } from '@/main/ipcRpcChannel';
import { screenMessageChannel } from '@/preload/hostChannels';

type IpcListener = (event: { readonly sender: unknown }, message: unknown) => void;

class FakeIpc {
  public readonly listeners: Map<string, IpcListener[]> = new Map();

  public on(channel: string, listener: IpcListener): this {
    this.listeners.set(channel, [...(this.listeners.get(channel) ?? []), listener]);
    return this;
  }

  public removeListener(channel: string, listener: IpcListener): this {
    this.listeners.set(
      channel,
      (this.listeners.get(channel) ?? []).filter((candidate) => candidate !== listener),
    );
    return this;
  }

  public emit(channel: string, sender: unknown, message: unknown): void {
    for (const listener of this.listeners.get(channel) ?? []) {
      listener({ sender }, message);
    }
  }
}

class FakeContents {
  public readonly sent: { readonly channel: string; readonly message: unknown }[] = [];
  public isClosed: boolean = false;

  public send(channel: string, message: unknown): void {
    this.sent.push({ channel, message });
  }

  public isDestroyed(): boolean {
    return this.isClosed;
  }
}

function createChannel(): { channel: IpcRpcChannel; ipc: FakeIpc; contents: FakeContents } {
  const ipc: FakeIpc = new FakeIpc();
  const contents: FakeContents = new FakeContents();
  const channel: IpcRpcChannel = new IpcRpcChannel(ipc as never, contents as never);
  return { channel, ipc, contents };
}

describe('IpcRpcChannel', () => {
  it('passes on only the messages its own window sent', () => {
    const { channel, ipc, contents } = createChannel();
    const received: unknown[] = [];
    channel.onDidReceiveMessage((message) => {
      received.push(message);
    });

    ipc.emit(screenMessageChannel, contents, { id: 'mine' });
    ipc.emit(screenMessageChannel, new FakeContents(), { id: 'another window' });

    expect(received).toEqual([{ id: 'mine' }]);
  });

  it('stops listening once disposed', () => {
    const { channel, ipc, contents } = createChannel();
    const received: unknown[] = [];
    channel.onDidReceiveMessage((message) => {
      received.push(message);
    }).dispose();

    ipc.emit(screenMessageChannel, contents, { id: 'late' });

    expect(received).toEqual([]);
  });

  it('sends answers to its window and drops them after the window is gone', async () => {
    const { channel, contents } = createChannel();

    expect(await channel.postMessage({ id: 'answer' })).toBe(true);
    contents.isClosed = true;
    expect(await channel.postMessage({ id: 'too late' })).toBe(false);
    expect(contents.sent).toEqual([{ channel: screenMessageChannel, message: { id: 'answer' } }]);
  });
});
