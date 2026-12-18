import fs from 'node:fs';
import path from 'node:path';

import type { Dialog, OpenDialogReturnValue } from 'electron';

export interface WorkspacePickerDependencies {
  readonly dialog: Pick<Dialog, 'showOpenDialog'>;
  readonly storyboardHome: string;
}

interface DesktopState {
  readonly lastWorkPath?: string;
}

export type WorkFolderPurpose = 'open' | 'create';

const desktopStateFileName: string = 'desktop.json';
const dialogTitles: Readonly<Record<WorkFolderPurpose, string>> = {
  open: '작품 폴더 열기',
  create: '새 작품을 만들 빈 폴더 고르기',
};

export class WorkspacePicker {
  public constructor(private readonly deps: WorkspacePickerDependencies) {}

  public lastWorkPath(): string | undefined {
    const state: DesktopState = this.readState();
    const lastWorkPath: string | undefined = state.lastWorkPath;
    return lastWorkPath !== undefined && fs.existsSync(lastWorkPath) ? lastWorkPath : undefined;
  }

  public async choose(purpose: WorkFolderPurpose): Promise<string | undefined> {
    const picked: OpenDialogReturnValue = await this.deps.dialog.showOpenDialog({
      title: dialogTitles[purpose],
      properties: ['openDirectory', 'createDirectory'],
    });
    const workPath: string | undefined = picked.canceled ? undefined : picked.filePaths[0];

    if (workPath !== undefined) {
      this.writeState({ lastWorkPath: workPath });
    }
    return workPath;
  }

  private stateFile(): string {
    return path.join(this.deps.storyboardHome, desktopStateFileName);
  }

  private readState(): DesktopState {
    if (!fs.existsSync(this.stateFile())) {
      return {};
    }

    const parsed: unknown = JSON.parse(fs.readFileSync(this.stateFile(), 'utf8'));
    const lastWorkPath: unknown =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>).lastWorkPath
        : undefined;
    return typeof lastWorkPath === 'string' ? { lastWorkPath } : {};
  }

  private writeState(state: DesktopState): void {
    fs.mkdirSync(this.deps.storyboardHome, { recursive: true });
    fs.writeFileSync(this.stateFile(), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  }
}
