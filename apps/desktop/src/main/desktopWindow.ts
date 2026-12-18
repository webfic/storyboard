import path from 'node:path';

import { BrowserWindow } from 'electron';

export interface DesktopWindowOptions {
  readonly bundleDirectory: string;
}

const windowWidthPx: number = 1200;
const windowHeightPx: number = 820;
const minimumWindowWidthPx: number = 720;
const minimumWindowHeightPx: number = 520;

export class DesktopWindow {
  private window: BrowserWindow | undefined;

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
    void window.loadFile(path.join(this.options.bundleDirectory, 'renderer', 'index.html'));
    this.window = window;
    return window;
  }

  public reload(): void {
    this.window?.webContents.reload();
  }

  public close(): void {
    this.window?.close();
    this.window = undefined;
  }
}
