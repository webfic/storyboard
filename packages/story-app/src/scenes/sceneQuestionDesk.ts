import { randomUUID } from 'node:crypto';
import {
  replacePendingStatements,
  type ICardRepository,
  type IChronologyRepository,
  type ISceneRepository,
  type SceneRosterEntry,
} from '@storyboard/story-model';
import type { ISessionStore, IWorkspaceStores } from '@storyboard/story-cache';
import type { ElementBundle } from '@storyboard/story-contracts';
import {
  ChronologyParseError,
  describeKnownAppointment,
  describeSceneAnchor,
  findOpenSceneQuestions,
  joinStoryPath,
  knownAppointmentsOf,
  readSceneAnswer,
  removeSceneStart,
  sceneCacheRelativeDirectory,
  type Beat,
  type KnownAppointment,
  type SceneAnchor,
  type SceneAnswer,
  type SceneAnswerReading,
  type SceneBeat,
  type SceneHeader,
  type SceneQuestion,
  type SceneQuestionId,
  type Statement,
  type StoryChronology,
  type StoryUri,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';

export interface SceneQuestionDeskDependencies {
  readonly scenes: ISceneRepository;
  readonly chronology: IChronologyRepository;
  readonly fileSystem: IFileSystem;
  readonly cards: ICardRepository;
  readonly workspaceStores: IWorkspaceStores;
}

export interface SceneQuestionView {
  readonly stem: string;
  readonly questions: readonly SceneQuestion[];
  readonly known: readonly string[];
}

export type SceneQuestionLookup =
  | { readonly ok: true; readonly view: SceneQuestionView }
  | { readonly ok: false; readonly message: string };

export type SceneAnswerResult =
  | {
      readonly ok: true;
      readonly written: readonly SceneAnchor[];
      readonly hasNoAppointments: boolean;
      readonly proposedTo?: string;
      readonly view: SceneQuestionView;
    }
  | { readonly ok: false; readonly message: string };

export type SceneAnchorRemoval =
  | { readonly ok: true; readonly stem: string; readonly removed: readonly string[]; readonly hadNoAppointments: boolean }
  | { readonly ok: false; readonly message: string };

export interface SceneFixedTimes {
  readonly start?: SceneAnchor;
  readonly lines: readonly string[];
}

interface SceneQuestionMemory {
  readonly appointments?: 'none';
}

const memoryFileName: string = 'questions.json';

function castOf(header: SceneHeader, beats: readonly Beat[]): string[] {
  return [...new Set([...(header.cast ?? []), ...beats.flatMap((beat) => beat.cast ?? [])])];
}

export class SceneQuestionDesk {
  public constructor(private readonly dependencies: SceneQuestionDeskDependencies) {}

  public async open(workspaceRoot: StoryUri, reference: string): Promise<SceneQuestionLookup> {
    const found: SceneRosterEntry | undefined = await this.dependencies.scenes.find(workspaceRoot, reference);
    if (found === undefined) {
      return { ok: false, message: `씬이 없습니다: ${reference}` };
    }

    try {
      return { ok: true, view: await this.viewOf(workspaceRoot, found) };
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return { ok: false, message: error.message };
      }
      throw error;
    }
  }

  public async answer(
    workspaceRoot: StoryUri,
    reference: string,
    id: SceneQuestionId,
    answer: SceneAnswer,
    everyDayCard?: string,
  ): Promise<SceneAnswerResult> {
    const opened: SceneQuestionLookup = await this.open(workspaceRoot, reference);
    if (!opened.ok) {
      return opened;
    }

    const question: SceneQuestion | undefined = opened.view.questions.find((open) => open.id === id);
    const reading: SceneAnswerReading | undefined = question === undefined ? undefined : readSceneAnswer(question, answer);
    const card: ElementBundle | undefined =
      everyDayCard === undefined ? undefined : await this.dependencies.cards.findBundleBySlug(workspaceRoot, everyDayCard);
    if (reading === undefined) {
      return { ok: false, message: `${opened.view.stem} 에는 이미 답한 질문입니다: ${id}` };
    }
    if (!reading.ok) {
      return { ok: false, message: reading.problem };
    }
    if (everyDayCard !== undefined && (card === undefined || id !== 'appointments' || reading.anchors.length === 0)) {
      return { ok: false, message: card === undefined ? `카드가 없습니다: ${everyDayCard}` : '--every-day 는 약속을 적을 때만 씁니다.' };
    }

    const written: SceneAnswerResult = await this.write(workspaceRoot, opened.view.stem, reading);
    return card === undefined || !written.ok ? written : { ...written, proposedTo: await this.proposeEveryDay(workspaceRoot, card, reading.anchors) };
  }

  public async forget(workspaceRoot: StoryUri, reference: string): Promise<SceneAnchorRemoval> {
    const found: SceneRosterEntry | undefined = await this.dependencies.scenes.find(workspaceRoot, reference);
    if (found === undefined) {
      return { ok: false, message: `씬이 없습니다: ${reference}` };
    }

    const { header } = found.content;
    const anchors: readonly SceneAnchor[] = header.anchors ?? [];
    const start: SceneAnchor | undefined = anchors.find(({ kind }) => kind === 'start');
    const { scenes } = this.dependencies;
    const beats: readonly SceneBeat[] =
      (await scenes.readByUri(scenes.sceneUri(workspaceRoot, found.file.stem))).card.beats ?? [];
    const startless: readonly SceneBeat[] | undefined = start === undefined ? undefined : removeSceneStart(beats, start);
    const memory: SceneQuestionMemory = await this.recall(workspaceRoot, header.id);
    if (anchors.length > 0) {
      await this.dependencies.scenes.writeAnchors(workspaceRoot, found.file.stem, []);
    }
    if (startless !== undefined) {
      await this.dependencies.scenes.writeBeats(workspaceRoot, found.file.stem, startless);
    }
    if (memory.appointments === 'none') {
      await this.dependencies.fileSystem.delete(this.memoryUri(workspaceRoot, header.id));
    }

    return {
      ok: true,
      stem: found.file.stem,
      removed: anchors.map(describeSceneAnchor),
      hadNoAppointments: memory.appointments === 'none',
    };
  }

  public async fixedTimes(workspaceRoot: StoryUri, reference: string): Promise<SceneFixedTimes> {
    const entry: SceneRosterEntry | undefined = await this.dependencies.scenes.find(workspaceRoot, reference);
    if (entry === undefined) {
      return { lines: [] };
    }

    const anchors: readonly SceneAnchor[] = entry.content.header.anchors ?? [];
    const known: readonly KnownAppointment[] = await this.knownAppointments(workspaceRoot, entry);
    const start: SceneAnchor | undefined = anchors.find(({ kind }) => kind === 'start');

    return {
      ...(start === undefined ? {} : { start }),
      lines: [
        ...anchors.map(describeSceneAnchor),
        ...known.map((appointment) => `연대기의 약속 ${describeKnownAppointment(appointment)}`),
      ],
    };
  }

  private async write(workspaceRoot: StoryUri, stem: string, reading: Extract<SceneAnswerReading, { ok: true }>): Promise<SceneAnswerResult> {
    const found: SceneRosterEntry | undefined = await this.dependencies.scenes.find(workspaceRoot, stem);
    if (found === undefined) {
      return { ok: false, message: `씬이 없습니다: ${stem}` };
    }

    if (reading.anchors.length > 0) {
      const anchors: readonly SceneAnchor[] = [...(found.content.header.anchors ?? []), ...reading.anchors];
      await this.dependencies.scenes.writeAnchors(workspaceRoot, stem, anchors);
    }
    if (reading.hasNoAppointments) {
      await this.remember(workspaceRoot, found.content.header.id, { appointments: 'none' });
    }

    const refreshed: SceneRosterEntry = (await this.dependencies.scenes.find(workspaceRoot, stem)) ?? found;
    return {
      ok: true,
      written: reading.anchors,
      hasNoAppointments: reading.hasNoAppointments,
      view: await this.viewOf(workspaceRoot, refreshed),
    };
  }

  private async proposeEveryDay(workspaceRoot: StoryUri, card: ElementBundle, anchors: readonly SceneAnchor[]): Promise<string> {
    const statements: readonly Statement[] = anchors.map((anchor): Statement => ({
      facet: 'fact',
      value: `매일 ${describeSceneAnchor({ ...anchor, day: 1 }).replace(/^약속 /, '')}`,
      source: { origin: 'author', command: 'scene plot' },
    }));
    const sessions: ISessionStore = await this.dependencies.workspaceStores.openSessions(workspaceRoot);
    sessions.save({
      id: randomUUID(),
      kind: 'studio',
      elementId: card.header.id,
      openedAt: new Date().toISOString(),
      pendingCount: statements.length,
      data: replacePendingStatements({ title: 'scene plot' }, statements),
    });
    return card.header.slug;
  }

  private async viewOf(workspaceRoot: StoryUri, entry: SceneRosterEntry): Promise<SceneQuestionView> {
    const { header } = entry.content;
    const anchors: readonly SceneAnchor[] = header.anchors ?? [];
    const known: readonly KnownAppointment[] = await this.knownAppointments(workspaceRoot, entry);
    const memory: SceneQuestionMemory = await this.recall(workspaceRoot, header.id);

    return {
      stem: entry.file.stem,
      questions: findOpenSceneQuestions({
        anchors,
        ...(header.time === undefined ? {} : { timeText: header.time }),
        knownAppointments: known,
        hasNoAppointments: memory.appointments === 'none',
      }),
      known: [
        ...anchors.map(describeSceneAnchor),
        ...known.map((appointment) => `연대기의 약속 ${describeKnownAppointment(appointment)}`),
      ],
    };
  }

  private async knownAppointments(workspaceRoot: StoryUri, entry: SceneRosterEntry): Promise<KnownAppointment[]> {
    const chronology: StoryChronology | undefined = await this.dependencies.chronology.read(workspaceRoot);
    return knownAppointmentsOf(chronology, entry.content.header.id, castOf(entry.content.header, entry.content.beats));
  }

  private memoryUri(workspaceRoot: StoryUri, sceneId: string): StoryUri {
    return joinStoryPath(workspaceRoot, sceneCacheRelativeDirectory(sceneId), memoryFileName);
  }

  private async recall(workspaceRoot: StoryUri, sceneId: string): Promise<SceneQuestionMemory> {
    const uri: StoryUri = this.memoryUri(workspaceRoot, sceneId);
    if (!(await this.dependencies.fileSystem.exists(uri))) {
      return {};
    }

    try {
      const parsed: unknown = JSON.parse(new TextDecoder().decode(await this.dependencies.fileSystem.readFile(uri)));
      return typeof parsed === 'object' && parsed !== null && 'appointments' in parsed && parsed.appointments === 'none'
        ? { appointments: 'none' }
        : {};
    } catch {
      return {};
    }
  }

  private async remember(workspaceRoot: StoryUri, sceneId: string, memory: SceneQuestionMemory): Promise<void> {
    const { fileSystem } = this.dependencies;
    await fileSystem.createDirectory(joinStoryPath(workspaceRoot, sceneCacheRelativeDirectory(sceneId)));
    await fileSystem.writeFile(
      this.memoryUri(workspaceRoot, sceneId),
      new TextEncoder().encode(`${JSON.stringify(memory, null, 2)}\n`),
    );
  }
}
