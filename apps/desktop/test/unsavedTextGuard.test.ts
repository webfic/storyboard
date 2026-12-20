import { describe, expect, it, vi } from 'vitest';

import { UnsavedTextGuard } from '@/main/unsavedTextGuard';
import { finishSavingChannel, savingFinishedChannel } from '@/preload/hostChannels';

type IpcListener = (event: { readonly sender: unknown }, isSaved: unknown) => void;

const backButton: number = 0;
const leaveButton: number = 1;

class FakeIpc {
  public readonly listeners: Set<IpcListener> = new Set();

  public on(channel: string, listener: IpcListener): this {
    expect(channel).toBe(savingFinishedChannel);
    this.listeners.add(listener);
    return this;
  }

  public removeListener(_channel: string, listener: IpcListener): this {
    this.listeners.delete(listener);
    return this;
  }

  public answer(sender: unknown, isSaved: unknown): void {
    for (const listener of [...this.listeners]) {
      listener({ sender }, isSaved);
    }
  }
}

class FakeContents {
  public readonly sent: string[] = [];

  public send(channel: string): void {
    this.sent.push(channel);
  }
}

function createGuard(pressedButton: number = backButton): {
  guard: UnsavedTextGuard;
  ipc: FakeIpc;
  contents: FakeContents;
  showMessageBox: ReturnType<typeof vi.fn>;
} {
  const ipc: FakeIpc = new FakeIpc();
  const contents: FakeContents = new FakeContents();
  const showMessageBox = vi.fn(async () => ({ response: pressedButton, checkboxChecked: false }));
  const guard: UnsavedTextGuard = new UnsavedTextGuard({
    ipc: ipc as never,
    contents: contents as never,
    dialog: { showMessageBox } as never,
    answerTimeoutMs: 20,
  });
  return { guard, ipc, contents, showMessageBox };
}

describe('UnsavedTextGuard', () => {
  it('lets the window go once its own page says everything is saved', async () => {
    const { guard, ipc, contents, showMessageBox } = createGuard();

    const leaving: Promise<boolean> = guard.canLeave();
    expect(contents.sent).toEqual([finishSavingChannel]);
    ipc.answer(new FakeContents(), false);
    ipc.answer(contents, true);

    expect(await leaving).toBe(true);
    expect(showMessageBox).not.toHaveBeenCalled();
    expect(ipc.listeners.size).toBe(0);
  });

  it('stays when some text is not saved and the writer goes back', async () => {
    const { guard, ipc, contents, showMessageBox } = createGuard(backButton);

    const leaving: Promise<boolean> = guard.canLeave();
    ipc.answer(contents, false);

    expect(await leaving).toBe(false);
    expect(showMessageBox).toHaveBeenCalledTimes(1);
  });

  it('leaves without the text only when the writer says so', async () => {
    const { guard, ipc, contents } = createGuard(leaveButton);

    const leaving: Promise<boolean> = guard.canLeave();
    ipc.answer(contents, false);

    expect(await leaving).toBe(true);
  });

  it('asks the writer when the page does not answer', async () => {
    const { guard, ipc, showMessageBox } = createGuard(leaveButton);

    expect(await guard.canLeave()).toBe(true);

    expect(showMessageBox).toHaveBeenCalledTimes(1);
    expect(ipc.listeners.size).toBe(0);
  });

  it('asks the page once while an answer is awaited, and again the next time', async () => {
    const { guard, ipc, contents } = createGuard();

    const first: Promise<boolean> = guard.canLeave();
    const second: Promise<boolean> = guard.canLeave();
    ipc.answer(contents, true);
    await Promise.all([first, second]);
    expect(contents.sent).toHaveLength(1);

    const third: Promise<boolean> = guard.canLeave();
    ipc.answer(contents, true);
    expect(await third).toBe(true);
    expect(contents.sent).toHaveLength(2);
  });
});
