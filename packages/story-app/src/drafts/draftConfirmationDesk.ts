import {
  addStoryStateEntries,
  confirmationEntry,
  describeChronologyWhen,
  mainThreadId,
  motifQuestionId,
  removeStoryStateEntries,
  withOpenCount,
  type ChronologyScene,
  type ConfirmationQuestion,
  type DraftConfirmationBook,
  type DraftConfirmationItem,
  type StoryState,
  type StoryStateEntry,
  type StoryUri,
} from '@storyboard/story-format';
import type { ISceneRepository, SceneRoster, SceneRosterEntry } from '@storyboard/story-model';
import type { StoryLedger } from '@storyboard/story-memory';
import { questionItems, type DraftConfirmations } from '#app/drafts/draftConfirmations';
import type { ChronologyManager } from '#app/chronology/chronologyManager';
import type { ChronologyEditResult } from '#app/chronology/chronologyView';

export type ConfirmationReply =
  | { readonly kind: 'take'; readonly written?: string }
  | { readonly kind: 'secret'; readonly written?: string; readonly reveal?: string; readonly when?: string }
  | { readonly kind: 'drop' }
  | { readonly kind: 'motifs'; readonly picks: readonly number[] }
  | { readonly kind: 'skip' };

export interface ConfirmationScene {
  readonly id: string;
  readonly stem: string;
  readonly order: number;
  readonly thread: string;
}

export interface PendingDraftConfirmations {
  readonly scene: ConfirmationScene;
  readonly questions: readonly ConfirmationQuestion[];
  readonly passed: readonly DraftConfirmationItem[];
  readonly isReviewed: boolean;
}

export type DraftConfirmationDecision =
  | { readonly ok: true; readonly lines: readonly string[] }
  | { readonly ok: false; readonly message: string };

export interface DraftConfirmationDeskDependencies {
  readonly confirmations: DraftConfirmations;
  readonly storyLedger: Pick<StoryLedger, 'read' | 'write'>;
  readonly chronology: Pick<ChronologyManager, 'view' | 'addEvent'>;
  readonly scenes: Pick<ISceneRepository, 'loadRoster'>;
}

export const passedQuestionId: string = 'passed';

const noReveal: string = 'none';

interface ConfirmationTurn {
  readonly scene: ConfirmationScene;
  readonly book: DraftConfirmationBook;
  readonly question: ConfirmationQuestion;
}

function sceneOf(entry: SceneRosterEntry): ConfirmationScene {
  return {
    id: entry.content.header.id,
    stem: entry.file.stem,
    order: entry.file.order,
    thread: entry.entry?.thread ?? mainThreadId,
  };
}

function withoutQuestion(book: DraftConfirmationBook, id: string): DraftConfirmationBook {
  return { ...book, open: book.open.filter((question) => question.id !== id) };
}

function rewritten(item: DraftConfirmationItem, written: string | undefined): DraftConfirmationItem {
  return written === undefined ? item : { ...item, text: written };
}

function droppedLine(item: DraftConfirmationItem, stem: string): string {
  const where: string = item.at === undefined ? '' : ` (비트 ${item.at} 근처)`;
  return `버렸습니다: ${item.text}\n  초고에는 그대로 남아 있습니다${where}. 빼려면: storyboard draft edit ${stem} --instruction "<무엇을 뺄지>"`;
}

export function lostBookMessage(stem: string, order: number): string {
  return [
    `${stem}에 답할 확인이 남아 있지만 질문이 이 기기에 없습니다 (질문은 작품 캐시에만 있어 다른 기기로 넘어가지 않습니다).`,
    `  질문을 다시 뽑기: storyboard state generate ${order} --force (모델 호출 1회)`,
  ].join('\n');
}

function readPicks(picks: readonly number[], count: number): ReadonlySet<number> | string {
  const outside: number | undefined = picks.find((pick) => !Number.isInteger(pick) || pick < 0 || pick > count);
  if (outside !== undefined) {
    return `번호는 0부터 ${count}까지입니다: ${outside}`;
  }
  return new Set(picks.filter((pick) => pick > 0));
}

export class DraftConfirmationDesk {
  public constructor(private readonly dependencies: DraftConfirmationDeskDependencies) {}

  public async pending(workspaceRoot: StoryUri, stem: string): Promise<PendingDraftConfirmations | string> {
    const scene: ConfirmationScene | undefined = await this.findScene(workspaceRoot, stem);
    if (scene === undefined) {
      return `씬이 없습니다: ${stem}`;
    }
    const book: DraftConfirmationBook | undefined = await this.dependencies.confirmations.readBook(workspaceRoot, scene.id);
    if (book === undefined && (await this.dependencies.confirmations.openFor(workspaceRoot, stem)) > 0) {
      return lostBookMessage(stem, scene.order);
    }
    return book === undefined
      ? { scene, questions: [], passed: [], isReviewed: true }
      : { scene, questions: book.open, passed: book.passed, isReviewed: book.isReviewed };
  }

  public async answer(
    workspaceRoot: StoryUri,
    stem: string,
    questionId: string,
    reply: ConfirmationReply,
  ): Promise<DraftConfirmationDecision> {
    const turn: ConfirmationTurn | string = await this.turnOf(workspaceRoot, stem, questionId);
    if (typeof turn === 'string') {
      return { ok: false, message: turn };
    }
    if (reply.kind === 'skip') {
      return { ok: true, lines: [] };
    }
    if (reply.kind === 'motifs' || turn.question.kind === 'motifs') {
      return reply.kind === 'motifs'
        ? await this.pickMotifs(workspaceRoot, turn, reply.picks)
        : { ok: false, message: '소품·상징 묶음은 받을 번호로 답합니다 (아무것도 받지 않으면 0).' };
    }

    const item: DraftConfirmationItem = turn.question.item;
    switch (reply.kind) {
      case 'take':
        return await this.settle(workspaceRoot, turn, [rewritten(item, reply.written)], [], [`받았습니다: ${reply.written ?? item.text}`]);
      case 'secret':
        return await this.keepSecret(workspaceRoot, turn, rewritten(item, reply.written), reply);
      case 'drop':
        return await this.settle(workspaceRoot, turn, [], [item], [droppedLine(item, turn.scene.stem), ...(await this.readersOf(workspaceRoot, turn, [item]))]);
    }
  }

  public async review(workspaceRoot: StoryUri, stem: string, drops: readonly number[]): Promise<DraftConfirmationDecision> {
    const scene: ConfirmationScene | undefined = await this.findScene(workspaceRoot, stem);
    const book: DraftConfirmationBook | undefined =
      scene === undefined ? undefined : await this.dependencies.confirmations.readBook(workspaceRoot, scene.id);
    if (scene === undefined || book === undefined) {
      return { ok: false, message: `확인할 것이 없는 씬입니다: ${stem}` };
    }
    const picked: ReadonlySet<number> | string = readPicks(drops, book.passed.length);
    if (typeof picked === 'string') {
      return { ok: false, message: picked };
    }

    const removed: readonly DraftConfirmationItem[] = book.passed.filter((_, index) => picked.has(index + 1));
    if (removed.length > 0) {
      const ledger: StoryState = await this.dependencies.storyLedger.read(workspaceRoot, scene.thread);
      const entries: readonly StoryStateEntry[] = removed.map((item) => confirmationEntry(item, scene.order));
      await this.dependencies.storyLedger.write(workspaceRoot, scene.thread, removeStoryStateEntries(ledger, entries));
    }
    await this.dependencies.confirmations.writeBook(workspaceRoot, {
      ...book,
      passed: book.passed.filter((_, index) => !picked.has(index + 1)),
      dropped: [...book.dropped, ...removed],
      isReviewed: true,
    });
    return { ok: true, lines: removed.length === 0 ? ['그대로 받은 것을 모두 둡니다.'] : removed.map((item) => droppedLine(item, scene.stem)) };
  }

  private async pickMotifs(workspaceRoot: StoryUri, turn: ConfirmationTurn, picks: readonly number[]): Promise<DraftConfirmationDecision> {
    const items: readonly DraftConfirmationItem[] = questionItems(turn.question);
    const picked: ReadonlySet<number> | string = readPicks(picks, items.length);
    if (typeof picked === 'string') {
      return { ok: false, message: picked };
    }
    const taken: DraftConfirmationItem[] = items.filter((_, index) => picked.has(index + 1));
    const dropped: DraftConfirmationItem[] = items.filter((_, index) => !picked.has(index + 1));
    return await this.settle(workspaceRoot, turn, taken, dropped, [
      ...taken.map((item) => `받았습니다: ${item.text}`),
      ...dropped.map((item) => droppedLine(item, turn.scene.stem)),
    ]);
  }

  private async keepSecret(
    workspaceRoot: StoryUri,
    turn: ConfirmationTurn,
    item: DraftConfirmationItem,
    reply: Extract<ConfirmationReply, { readonly kind: 'secret' }>,
  ): Promise<DraftConfirmationDecision> {
    const when: string | undefined = reply.when ?? item.when ?? (await this.dayOf(workspaceRoot, turn.scene.id));
    if (when === undefined) {
      return { ok: false, message: '이 일이 언제인지 --when 으로 적어 주세요 (예: «3일째 밤», «7년 전»).' };
    }

    const reveal: string | undefined = reply.reveal === undefined || reply.reveal === noReveal ? undefined : reply.reveal;
    const added: ChronologyEditResult = await this.dependencies.chronology.addEvent(
      workspaceRoot,
      `secret-${turn.scene.stem}-${item.id}`,
      {
        when,
        what: item.text,
        ...(item.witnesses === undefined || item.witnesses.length === 0 ? {} : { knows: item.witnesses }),
        ...(reveal === undefined ? {} : { reveal }),
      },
      reply.written === undefined ? 'agent' : 'author',
    );
    if (!added.ok) {
      return added;
    }
    const revealLine: string = reveal === undefined ? '밝히는 씬 없이' : `${reveal}에서 밝히도록`;
    return await this.settle(workspaceRoot, turn, [], [], [`연대기에 숨은 사건으로 적었습니다 (${when}, ${revealLine}): ${item.text}`]);
  }

  private async settle(
    workspaceRoot: StoryUri,
    turn: ConfirmationTurn,
    taken: readonly DraftConfirmationItem[],
    dropped: readonly DraftConfirmationItem[],
    lines: readonly string[],
  ): Promise<DraftConfirmationDecision> {
    const { storyLedger, confirmations } = this.dependencies;
    const { scene, book, question } = turn;
    const ledger: StoryState = await storyLedger.read(workspaceRoot, scene.thread);
    const added: StoryState = addStoryStateEntries(ledger, taken.map((item) => confirmationEntry(item, scene.order)));
    const next: DraftConfirmationBook = { ...withoutQuestion(book, question.id), dropped: [...book.dropped, ...dropped] };

    await storyLedger.write(workspaceRoot, scene.thread, withOpenCount(added, scene.order, next.open.length));
    await confirmations.writeBook(workspaceRoot, next);
    return { ok: true, lines };
  }

  private async readersOf(
    workspaceRoot: StoryUri,
    turn: ConfirmationTurn,
    items: readonly DraftConfirmationItem[],
  ): Promise<string[]> {
    const ids: ReadonlySet<string> = new Set(items.map((item) => item.id));
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const readers: string[] = [];
    for (const entry of roster.entries.filter((candidate) => candidate.file.order > turn.scene.order)) {
      const book: DraftConfirmationBook | undefined = await this.dependencies.confirmations.readBook(workspaceRoot, entry.content.header.id);
      if ((book?.received ?? []).some((received) => received.scene === turn.scene.id && ids.has(received.item))) {
        readers.push(entry.file.stem);
      }
    }
    return readers.length === 0
      ? []
      : [`  이것을 «확인 전»으로 받아 쓴 씬: ${readers.join(', ')} (다시 쓰려면 storyboard draft generate <씬> --force)`];
  }

  private async turnOf(workspaceRoot: StoryUri, stem: string, questionId: string): Promise<ConfirmationTurn | string> {
    const scene: ConfirmationScene | undefined = await this.findScene(workspaceRoot, stem);
    if (scene === undefined) {
      return `씬이 없습니다: ${stem}`;
    }
    const book: DraftConfirmationBook | undefined = await this.dependencies.confirmations.readBook(workspaceRoot, scene.id);
    const question: ConfirmationQuestion | undefined = book?.open.find((candidate) => candidate.id === questionId);
    if (book === undefined || question === undefined) {
      return `답할 질문이 없습니다: ${stem} ${questionId}${questionId === motifQuestionId ? ' (소품·상징 묶음)' : ''}`;
    }
    return { scene, book, question };
  }

  private async dayOf(workspaceRoot: StoryUri, sceneId: string): Promise<string | undefined> {
    const placement: ChronologyScene | undefined = (await this.dependencies.chronology.view(workspaceRoot)).chronology.scenes.find(
      (candidate) => candidate.scene === sceneId,
    );
    if (placement === undefined || (placement.day === undefined && placement.before === undefined)) {
      return undefined;
    }
    return describeChronologyWhen({
      ...(placement.day === undefined ? {} : { day: placement.day }),
      ...(placement.before === undefined ? {} : { before: placement.before }),
    });
  }

  private async findScene(workspaceRoot: StoryUri, stem: string): Promise<ConfirmationScene | undefined> {
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const entry: SceneRosterEntry | undefined = roster.entries.find((candidate) => candidate.file.stem === stem);
    return entry === undefined ? undefined : sceneOf(entry);
  }
}
