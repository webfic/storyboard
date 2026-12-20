import type { Dialog, IpcMain, IpcMainEvent, MessageBoxReturnValue, WebContents } from 'electron';

import { finishSavingChannel, savingFinishedChannel } from '@/preload/hostChannels';

export interface UnsavedTextGuardDependencies {
  readonly ipc: Pick<IpcMain, 'on' | 'removeListener'>;
  readonly contents: Pick<WebContents, 'send'>;
  readonly dialog: Pick<Dialog, 'showMessageBox'>;
  readonly answerTimeoutMs?: number;
}

export class UnsavedTextGuard {
  public static readonly DEFAULT_ANSWER_TIMEOUT_MS: number = 5000;

  private static readonly BACK_BUTTON: number = 0;
  private static readonly LEAVE_BUTTON: number = 1;

  private leaving: Promise<boolean> | undefined;

  public constructor(private readonly deps: UnsavedTextGuardDependencies) {}

  public canLeave(): Promise<boolean> {
    this.leaving ??= this.saveOrAsk().finally((): void => {
      this.leaving = undefined;
    });
    return this.leaving;
  }

  private async saveOrAsk(): Promise<boolean> {
    const isEverythingSaved: boolean = await this.finishSaving();
    return isEverythingSaved || (await this.confirmLeavingWithoutText());
  }

  private finishSaving(): Promise<boolean> {
    const { ipc, contents, answerTimeoutMs = UnsavedTextGuard.DEFAULT_ANSWER_TIMEOUT_MS } = this.deps;

    return new Promise<boolean>((resolve) => {
      const settle = (isSaved: boolean): void => {
        clearTimeout(answerTimer);
        ipc.removeListener(savingFinishedChannel, receive);
        resolve(isSaved);
      };
      const receive = (event: IpcMainEvent, isSaved: unknown): void => {
        const isFromThisWindow: boolean = event.sender === contents;
        if (isFromThisWindow) {
          settle(isSaved === true);
        }
      };
      const answerTimer: ReturnType<typeof setTimeout> = setTimeout(() => settle(false), answerTimeoutMs);

      ipc.on(savingFinishedChannel, receive);
      contents.send(finishSavingChannel);
    });
  }

  private async confirmLeavingWithoutText(): Promise<boolean> {
    const answer: MessageBoxReturnValue = await this.deps.dialog.showMessageBox({
      type: 'warning',
      message: '아직 저장하지 못한 글이 있습니다.',
      detail: '이대로 나가면 그 글은 사라집니다.',
      buttons: ['돌아가기', '저장하지 않고 나가기'],
      defaultId: UnsavedTextGuard.BACK_BUTTON,
      cancelId: UnsavedTextGuard.BACK_BUTTON,
    });
    return answer.response === UnsavedTextGuard.LEAVE_BUTTON;
  }
}
