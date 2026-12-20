import path from 'node:path';

import { BrowserWindow, dialog, ipcMain } from 'electron';

import { UnsavedTextGuard } from '@/main/unsavedTextGuard';

export interface DesktopWindowOptions {
  readonly bundleDirectory: string;
}

const windowWidthPx: number = 1200;
const windowHeightPx: number = 820;
const minimumWindowWidthPx: number = 720;
const minimumWindowHeightPx: number = 520;

export class DesktopWindow {
  private window: BrowserWindow | undefined;
  private unsavedText: UnsavedTextGuard | undefined;

  public constructor(private readonly options: DesktopWindowOptions) {}

  public open(): BrowserWindow {
    const window: BrowserWindow = new BrowserWindow({
      width: windowWidthPx,
      height: windowHeightPx,
      minWidth: minimumWindowWidthPx,
      minHeight: minimumWindowHeightPx,
      title: 'Storyboard',
      webPreferences: {
        preload: path.join(this.options.bundleDirectory, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    this.unsavedText = new UnsavedTextGuard({ ipc: ipcMain, contents: window.webContents, dialog });
    window.on('close', (event): void => {
      event.preventDefault();
      void this.closeAfterSaving(window);
    });
    void window.loadFile(path.join(this.options.bundleDirectory, 'renderer', 'index.html'));
    this.window = window;
    return window;
  }

  public async canLeaveWork(): Promise<boolean> {
    return this.unsavedText === undefined || (await this.unsavedText.canLeave());
  }

  public reload(): void {
    this.window?.webContents.reload();
  }

  private async closeAfterSaving(window: BrowserWindow): Promise<void> {
    const canClose: boolean = (await this.canLeaveWork()) && !window.isDestroyed();
    if (canClose) {
      window.destroy();
    }
  }
}
