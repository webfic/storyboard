import { STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';

export type WorkChange = 'cards.listChanged' | 'scenes.listChanged';

export interface WorkChangeNoticesOptions {
  readonly onChange: (change: WorkChange) => void;
  readonly settleMs?: number;
}

export class WorkChangeNotices {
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

  private readonly pending: Set<WorkChange> = new Set<WorkChange>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  public constructor(private readonly options: WorkChangeNoticesOptions) {}

  public static classify(relativePath: string): WorkChange | undefined {
    const normalized: string = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const topDirectory: string = normalized.split('/')[0] ?? '';

    if (WorkChangeNotices.CARD_DIRECTORIES.includes(topDirectory)) {
      return 'cards.listChanged';
    }
    const isSceneChange: boolean =
      WorkChangeNotices.SCENE_DIRECTORIES.includes(topDirectory) ||
      WorkChangeNotices.SCENE_FILES.includes(normalized);
    return isSceneChange ? 'scenes.listChanged' : undefined;
  }

  public notice(relativePath: string): void {
    const change: WorkChange | undefined = WorkChangeNotices.classify(relativePath);
    if (change === undefined) {
      return;
    }

    this.pending.add(change);
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => this.flush(), this.options.settleMs ?? WorkChangeNotices.DEFAULT_SETTLE_MS);
  }

  public dispose(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.pending.clear();
  }

  private flush(): void {
    this.timer = undefined;
    for (const change of this.pending) {
      this.options.onChange(change);
    }
    this.pending.clear();
  }
}
