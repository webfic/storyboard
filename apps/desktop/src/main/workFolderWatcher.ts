import { watch, type FSWatcher } from 'node:fs';

import type { DisposableHandle } from '@storyboard/story-contracts';
import { WorkChangeNotices, type WorkChange } from '@storyboard/story-rpc-host';

export interface WorkFolderWatcherOptions {
  readonly folderPath: string;
  readonly onChange: (change: WorkChange) => void;
  readonly settleMs?: number;
}

export class WorkFolderWatcher {
  public constructor(private readonly options: WorkFolderWatcherOptions) {}

  public start(): DisposableHandle {
    const notices: WorkChangeNotices = new WorkChangeNotices({
      onChange: this.options.onChange,
      ...(this.options.settleMs === undefined ? {} : { settleMs: this.options.settleMs }),
    });
    const watcher: FSWatcher = watch(
      this.options.folderPath,
      { recursive: true },
      (_event: string, fileName: string | null): void => {
        if (fileName !== null) {
          notices.notice(fileName);
        }
      },
    );

    return {
      dispose: (): void => {
        watcher.close();
        notices.dispose();
      },
    };
  }
}
