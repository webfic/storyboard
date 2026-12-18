import {
  confirmationEntry,
  joinStoryPath,
  mainThreadId,
  parseDraftConfirmationBook,
  sceneCacheRelativeDirectory,
  serializeDraftConfirmationBook,
  type ConfirmationQuestion,
  type DraftConfirmationBook,
  type DraftConfirmationItem,
  type ReceivedConfirmation,
  type SceneStoryState,
  type StoryStateEntry,
  type StoryUri,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';
import type { IChronologyRepository, ISceneRepository, SceneRoster, SceneRosterEntry } from '@storyboard/story-model';

export interface OpenConfirmation {
  readonly stem: string;
  readonly order: number;
  readonly open: number;
}

export interface ConfirmationOverview {
  readonly open: readonly OpenConfirmation[];
  readonly lost: readonly OpenConfirmation[];
  readonly dropped: readonly { readonly stem: string; readonly count: number }[];
}

export interface DraftConfirmationsDependencies {
  readonly fileSystem: IFileSystem;
  readonly chronology: Pick<IChronologyRepository, 'read'>;
  readonly scenes: Pick<ISceneRepository, 'loadRoster' | 'readState'>;
}

export const unconfirmedMark: string = '(확인 전) ';

const bookFileName: string = 'confirmation.json';

export function describeHeldScene(stem: string, open: readonly OpenConfirmation[]): string {
  const first: string = open[0]?.stem ?? '';
  return [
    `앞 씬에 답하지 않은 확인이 남아 ${stem}을(를) 쓰지 않았습니다: ${open.map((scene) => `${scene.stem} ${scene.open}개`).join(', ')}`,
    `  답하기: storyboard state interview ${first}`,
    '  이번 실행만 넘기려면 --unconfirmed (확인 전의 것을 «확인 전»으로 표시해 전합니다)',
  ].join('\n');
}

export function questionItems(question: ConfirmationQuestion): readonly DraftConfirmationItem[] {
  return question.kind === 'item' ? [question.item] : question.items;
}

export class DraftConfirmations {
  public constructor(private readonly dependencies: DraftConfirmationsDependencies) {}

  public async isConfirming(workspaceRoot: StoryUri): Promise<boolean> {
    try {
      return (await this.dependencies.chronology.read(workspaceRoot)) !== undefined;
    } catch {
      return true;
    }
  }

  public async readBook(workspaceRoot: StoryUri, sceneId: string): Promise<DraftConfirmationBook | undefined> {
    const uri: StoryUri = this.bookUri(workspaceRoot, sceneId);
    if (!(await this.dependencies.fileSystem.exists(uri))) {
      return undefined;
    }
    return parseDraftConfirmationBook(new TextDecoder().decode(await this.dependencies.fileSystem.readFile(uri)));
  }

  public async writeBook(workspaceRoot: StoryUri, book: DraftConfirmationBook): Promise<void> {
    const { fileSystem } = this.dependencies;
    await fileSystem.createDirectory(joinStoryPath(workspaceRoot, sceneCacheRelativeDirectory(book.scene)));
    await fileSystem.writeFile(this.bookUri(workspaceRoot, book.scene), new TextEncoder().encode(serializeDraftConfirmationBook(book)));
  }

  public async openFor(workspaceRoot: StoryUri, stem: string): Promise<number> {
    if (!(await this.isConfirming(workspaceRoot))) {
      return 0;
    }
    return (await this.dependencies.scenes.readState(workspaceRoot, stem))?.open ?? 0;
  }

  public async openOrders(workspaceRoot: StoryUri): Promise<ReadonlySet<number>> {
    if (!(await this.isConfirming(workspaceRoot))) {
      return new Set<number>();
    }
    return new Set((await this.listOpen(workspaceRoot)).map((scene) => scene.order));
  }

  public async droppedTexts(workspaceRoot: StoryUri, orders: ReadonlySet<number>): Promise<string[]> {
    if (orders.size === 0 || !(await this.isConfirming(workspaceRoot))) {
      return [];
    }
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const texts: string[] = [];
    for (const entry of roster.entries.filter((candidate) => orders.has(candidate.file.order))) {
      const book: DraftConfirmationBook | undefined = await this.readBook(workspaceRoot, entry.content.header.id);
      texts.push(...(book?.dropped ?? []).map((item) => item.text));
    }
    return texts;
  }

  public async overview(workspaceRoot: StoryUri): Promise<ConfirmationOverview | undefined> {
    if (!(await this.isConfirming(workspaceRoot))) {
      return undefined;
    }
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const open: OpenConfirmation[] = await this.openOf(workspaceRoot, roster.entries);
    const lost: OpenConfirmation[] = [];
    const dropped: { readonly stem: string; readonly count: number }[] = [];
    for (const entry of roster.entries) {
      const book: DraftConfirmationBook | undefined = await this.readBook(workspaceRoot, entry.content.header.id);
      const waiting: OpenConfirmation | undefined = open.find((scene) => scene.stem === entry.file.stem);
      if (waiting !== undefined && book === undefined) {
        lost.push(waiting);
      }
      if ((book?.dropped.length ?? 0) > 0) {
        dropped.push({ stem: entry.file.stem, count: book?.dropped.length ?? 0 });
      }
    }
    return { open, lost, dropped };
  }

  public async listOpen(workspaceRoot: StoryUri): Promise<OpenConfirmation[]> {
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    return await this.openOf(workspaceRoot, roster.entries);
  }

  public async openBefore(workspaceRoot: StoryUri, sceneOrder: number, threadId: string): Promise<OpenConfirmation[]> {
    return await this.openOf(workspaceRoot, await this.earlierScenes(workspaceRoot, sceneOrder, threadId));
  }

  public async unconfirmedEntries(workspaceRoot: StoryUri, sceneOrder: number, threadId: string): Promise<StoryStateEntry[]> {
    return (await this.unconfirmedItems(workspaceRoot, sceneOrder, threadId)).map(
      ({ order, item }): StoryStateEntry => ({ ...confirmationEntry(item, order), text: `${unconfirmedMark}${item.text}` }),
    );
  }

  public async unconfirmedSources(workspaceRoot: StoryUri, sceneOrder: number, threadId: string): Promise<ReceivedConfirmation[]> {
    return (await this.unconfirmedItems(workspaceRoot, sceneOrder, threadId)).map(({ scene, item }) => ({ scene, item: item.id }));
  }

  public async openBeforeStem(workspaceRoot: StoryUri, stem: string): Promise<OpenConfirmation[]> {
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const target: SceneRosterEntry | undefined = roster.entries.find((entry) => entry.file.stem === stem);
    return target === undefined
      ? []
      : await this.openBefore(workspaceRoot, target.file.order, target.entry?.thread ?? mainThreadId);
  }

  private async unconfirmedItems(
    workspaceRoot: StoryUri,
    sceneOrder: number,
    threadId: string,
  ): Promise<{ readonly scene: string; readonly order: number; readonly item: DraftConfirmationItem }[]> {
    const found: { readonly scene: string; readonly order: number; readonly item: DraftConfirmationItem }[] = [];
    for (const scene of await this.earlierScenes(workspaceRoot, sceneOrder, threadId)) {
      const book: DraftConfirmationBook | undefined = await this.readBook(workspaceRoot, scene.content.header.id);
      const items: readonly DraftConfirmationItem[] = (book?.open ?? []).flatMap(questionItems);
      found.push(...items.map((item) => ({ scene: scene.content.header.id, order: scene.file.order, item })));
    }
    return found;
  }

  private async earlierScenes(workspaceRoot: StoryUri, sceneOrder: number, threadId: string): Promise<SceneRosterEntry[]> {
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    return roster.entries.filter(
      (entry) => entry.file.order < sceneOrder && (entry.entry?.thread ?? mainThreadId) === threadId,
    );
  }

  private async openOf(workspaceRoot: StoryUri, scenes: readonly SceneRosterEntry[]): Promise<OpenConfirmation[]> {
    const open: OpenConfirmation[] = [];
    for (const scene of scenes) {
      const state: SceneStoryState | undefined = await this.dependencies.scenes.readState(workspaceRoot, scene.file.stem);
      if ((state?.open ?? 0) > 0) {
        open.push({ stem: scene.file.stem, order: scene.file.order, open: state?.open ?? 0 });
      }
    }
    return open;
  }

  private bookUri(workspaceRoot: StoryUri, sceneId: string): StoryUri {
    return joinStoryPath(workspaceRoot, sceneCacheRelativeDirectory(sceneId), bookFileName);
  }
}
