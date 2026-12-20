import { extractErrorMessage } from '@storyboard/story-format';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import type { SceneListItem } from '#ui/lib/types';

export type DraftSaveState = 'idle' | 'waiting' | 'saving' | 'saved' | 'failed';

export interface DraftText {
  readonly exists: boolean;
  readonly body: string;
}

export interface FailedDraftSave {
  readonly stem: string;
  readonly title: string;
  readonly reason: string;
}

interface UnsavedDraft {
  readonly title: string;
  readonly body: string;
  readonly failureReason?: string;
}

export class UnsavedDrafts {
  private static readonly MISSING_SCENE_REASON: string = '이 씬을 작품에서 찾지 못했습니다.';

  private readonly drafts: Map<string, UnsavedDraft> = new Map<string, UnsavedDraft>();
  private readonly states: Map<string, DraftSaveState> = new Map<string, DraftSaveState>();
  private readonly runningSaves: Map<string, Promise<void>> = new Map<string, Promise<void>>();
  private readonly listeners: Set<() => void> = new Set<() => void>();
  private failures: readonly FailedDraftSave[] = [];

  public constructor(private readonly transport: IRpcTransport) {}

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return (): void => void this.listeners.delete(listener);
  };

  public readonly failedSaves = (): readonly FailedDraftSave[] => this.failures;

  public stateOf(sceneStem: string): DraftSaveState {
    return this.states.get(sceneStem) ?? 'idle';
  }

  public keep(scene: Pick<SceneListItem, 'stem' | 'slug' | 'title'>, body: string): void {
    const previousFailure: string | undefined = this.drafts.get(scene.stem)?.failureReason;
    this.drafts.set(scene.stem, {
      title: scene.title ?? scene.slug,
      body,
      ...(previousFailure === undefined ? {} : { failureReason: previousFailure }),
    });
    this.changeState(scene.stem, 'waiting');
  }

  public async read(sceneStem: string): Promise<DraftText> {
    await this.runningSaves.get(sceneStem);
    const unsaved: UnsavedDraft | undefined = this.drafts.get(sceneStem);
    if (unsaved !== undefined) {
      return { exists: true, body: unsaved.body };
    }

    this.changeState(sceneStem, 'idle');
    const read: StoryboardResponsePayload<'drafts.read'> = await callRpc(
      this.transport,
      'drafts.read',
      { sceneStem },
    );
    return { exists: read.exists, body: read.body };
  }

  public async save(sceneStem: string): Promise<boolean> {
    const save: Promise<void> = this.sendAfter(this.runningSaves.get(sceneStem), sceneStem);
    this.runningSaves.set(sceneStem, save);
    await save;
    return !this.drafts.has(sceneStem);
  }

  public readonly saveAll = async (): Promise<boolean> => {
    const sceneStems: readonly string[] = [...this.drafts.keys()];
    await Promise.all(sceneStems.map((sceneStem: string): Promise<boolean> => this.save(sceneStem)));
    return this.drafts.size === 0;
  };

  private async sendAfter(previousSave: Promise<void> | undefined, sceneStem: string): Promise<void> {
    await previousSave;
    const unsaved: UnsavedDraft | undefined = this.drafts.get(sceneStem);
    if (unsaved === undefined) {
      return;
    }

    this.changeState(sceneStem, 'saving');
    const failureReason: string | undefined = await this.send(sceneStem, unsaved.body);
    const hasNewerText: boolean = this.drafts.get(sceneStem) !== unsaved;
    if (hasNewerText) {
      return;
    }

    if (failureReason === undefined) {
      this.drafts.delete(sceneStem);
      this.changeState(sceneStem, 'saved');
    } else {
      this.drafts.set(sceneStem, { ...unsaved, failureReason });
      this.changeState(sceneStem, 'failed');
    }
  }

  private async send(sceneStem: string, body: string): Promise<string | undefined> {
    try {
      const saved: StoryboardResponsePayload<'drafts.save'> = await callRpc(
        this.transport,
        'drafts.save',
        { sceneStem, body },
      );
      return saved.status === 'missing' ? UnsavedDrafts.MISSING_SCENE_REASON : undefined;
    } catch (error: unknown) {
      return extractErrorMessage(error);
    }
  }

  private changeState(sceneStem: string, state: DraftSaveState): void {
    this.states.set(sceneStem, state);
    this.failures = [...this.drafts].flatMap(
      ([stem, { title, failureReason }]: [string, UnsavedDraft]): FailedDraftSave[] =>
        failureReason === undefined ? [] : [{ stem, title, reason: failureReason }],
    );
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}
