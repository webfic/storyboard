import { watch, type FSWatcher } from 'node:fs';

import { STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';
import type { DisposableHandle } from '@storyboard/story-contracts';

export type WorkFolderChange = 'cards.listChanged' | 'scenes.listChanged';

export interface WorkFolderWatcherOptions {
  readonly folderPath: string;
  readonly onChange: (change: WorkFolderChange) => void;
  readonly settleMs?: number;
}

export class WorkFolderWatcher {
  public static readonly DEFAULT_SETTLE_MS: number = 300;

  private static readonly CARD_DIRECTORIES: readonly string[] = [
    STORYBOARD_RELATIVE_PATHS.characterDirectory,
    STORYBOARD_RELATIVE_PATHS.backgroundDirectory,
    STORYBOARD_RELATIVE_PATHS.narratorDirectory,
  ];
  private static readonly SCENE_DIRECTORIES: readonly string[] = [
    STORYBOARD_RELATIVE_PATHS.sceneDirectory,
    STORYBOARD_RELATIVE_PATHS.draftDirectory,
  ];
  private static readonly SCENE_FILES: readonly string[] = [
    STORYBOARD_RELATIVE_PATHS.outlineChapters,
    STORYBOARD_RELATIVE_PATHS.structure,
  ];

  private readonly pending: Set<WorkFolderChange> = new Set<WorkFolderChange>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  public constructor(private readonly options: WorkFolderWatcherOptions) {}

  public start(): DisposableHandle {
    const watcher: FSWatcher = watch(
      this.options.folderPath,
      { recursive: true },
      (_event: string, fileName: string | null): void => this.notice(fileName),
    );

    return {
      dispose: (): void => {
        watcher.close();
        if (this.timer !== undefined) {
          clearTimeout(this.timer);
        }
      },
    };
  }

  public static classify(relativePath: string): WorkFolderChange | undefined {
    const normalized: string = relativePath.replace(/\\/g, '/');
    const topDirectory: string = normalized.split('/')[0] ?? '';

    if (WorkFolderWatcher.CARD_DIRECTORIES.includes(topDirectory)) {
      return 'cards.listChanged';
    }
    const isSceneChange: boolean =
      WorkFolderWatcher.SCENE_DIRECTORIES.includes(topDirectory) ||
      WorkFolderWatcher.SCENE_FILES.includes(normalized);
    return isSceneChange ? 'scenes.listChanged' : undefined;
  }

  private notice(fileName: string | null): void {
    const change: WorkFolderChange | undefined =
      fileName === null ? undefined : WorkFolderWatcher.classify(fileName);
    if (change === undefined) {
      return;
    }

    this.pending.add(change);
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => this.flush(), this.options.settleMs ?? WorkFolderWatcher.DEFAULT_SETTLE_MS);
  }

  private flush(): void {
    this.timer = undefined;
    for (const change of this.pending) {
      this.options.onChange(change);
    }
    this.pending.clear();
  }
}
