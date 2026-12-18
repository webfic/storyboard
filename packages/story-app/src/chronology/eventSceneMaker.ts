import {
  chronologyDayIndex,
  describeChronologyPoint,
  describeChronologyWhen,
  isSceneSlug,
  type ChronologyEvent,
  type ChronologyScene,
  type StoryUri,
} from '@storyboard/story-format';
import type { ISceneRepository, SceneRoster, SceneRosterEntry } from '@storyboard/story-model';
import type { ChronologyEditResult, ChronologyView, IChronologyRecords } from '#app/chronology/chronologyView';
import type { StudioCreateResult } from '#app/studio/studioCreateUseCase';
import type { StudioManager } from '#app/studio/studioManager';

export interface EventSceneRequest {
  readonly event: string;
  readonly after?: string;
  readonly slug?: string;
  readonly isDryRun: boolean;
}

export interface EventScenePlan {
  readonly event: ChronologyEvent;
  readonly slug: string;
  readonly what: string;
  readonly after: string;
  readonly when: string;
  readonly isPast: boolean;
  readonly cast: readonly string[];
  readonly place?: string;
  readonly time?: string;
  readonly dropped: readonly string[];
}

export interface MadeEventScene {
  readonly created: Extract<StudioCreateResult, { readonly ok: true }>;
  readonly isBeatWritten: boolean;
}

export type EventSceneResult =
  | { readonly ok: true; readonly plan: EventScenePlan; readonly made?: MadeEventScene }
  | { readonly ok: false; readonly message: string; readonly createdStem?: string };

export interface EventSceneMakerDependencies {
  readonly chronology: Pick<IChronologyRecords, 'view' | 'moveEventToScene'>;
  readonly scenes: Pick<ISceneRepository, 'loadRoster' | 'find' | 'rewriteContent'>;
  readonly studio: Pick<StudioManager, 'create'>;
}

interface Placed {
  readonly entry: SceneRosterEntry;
  readonly placement: ChronologyScene | undefined;
}

type Moved = { readonly ok: true; readonly isBeatWritten: boolean } | { readonly ok: false; readonly message: string };

type Planned = { readonly ok: true; readonly plan: EventScenePlan; readonly afterEntry: SceneRosterEntry } | { readonly ok: false; readonly message: string };

function placedScenes(roster: SceneRoster, view: ChronologyView): Placed[] {
  return roster.entries.map((entry) => ({
    entry,
    placement: view.chronology.scenes.find((scene) => scene.scene === entry.content.header.id),
  }));
}

function defaultAfter(placed: readonly Placed[], event: ChronologyEvent): SceneRosterEntry | string {
  if (event.when.before !== undefined) {
    return '이야기 앞의 사건은 회상으로 들어가므로 --after <씬> 으로 넣을 자리를 정해 주세요.';
  }
  const day: number = chronologyDayIndex(event.when);
  const earlier: readonly Placed[] = placed.filter(
    ({ placement }) => placement !== undefined && placement.aside === undefined && chronologyDayIndex(placement) <= day,
  );
  return earlier.at(-1)?.entry ?? '이 사건보다 이른 날에 놓인 씬이 없습니다. --after <씬> 으로 넣을 자리를 정해 주세요.';
}

function revealProblem(event: ChronologyEvent, after: SceneRosterEntry, roster: SceneRoster): string | undefined {
  const reveal: SceneRosterEntry | undefined = roster.entries.find((entry) => entry.content.header.id === event.reveal);
  if (reveal === undefined || after.file.order >= reveal.file.order) {
    return undefined;
  }
  return [
    `이 사건은 ${reveal.file.stem}에서 독자에게 밝히기로 되어 있어, ${after.file.stem} 뒤에 씬으로 두면 먼저 드러납니다.`,
    `  --after ${reveal.file.stem} 처럼 그 씬 뒤로 정하거나, 먼저 밝히는 씬을 고쳐 주세요 (storyboard chronology event set ${event.id} --reveal <씬>).`,
  ].join('\n');
}

function droppedLines(event: ChronologyEvent, view: ChronologyView): string[] {
  const nameOf = (id: string): string => view.names.get(id) ?? id;
  const who: ReadonlySet<string> = new Set(event.who ?? []);
  const knows: readonly string[] = (event.knows ?? []).filter((id) => !who.has(id));
  return [
    ...(knows.length === 0 ? [] : [`처음부터 아는 인물: ${knows.map(nameOf).join(', ')}`]),
    ...(event.learns ?? []).map((learning) => `알게 되는 인물: ${nameOf(learning.who)} (${nameOf(learning.scene)})`),
    ...(event.reveal === undefined ? [] : [`밝히는 씬: ${nameOf(event.reveal)} (씬이 되면 그 자리에서 드러납니다)`]),
    ...(event.tell === true ? ['아는 인물이 있으면 생성에 알림 (tell)'] : []),
  ];
}

function isPastAt(event: ChronologyEvent, after: Placed | undefined): boolean {
  if (event.when.before !== undefined) {
    return true;
  }
  return after?.placement !== undefined && chronologyDayIndex(event.when) < chronologyDayIndex(after.placement);
}

export class EventSceneMaker {
  public constructor(private readonly dependencies: EventSceneMakerDependencies) {}

  public async make(workspaceRoot: StoryUri, request: EventSceneRequest): Promise<EventSceneResult> {
    const view: ChronologyView = await this.dependencies.chronology.view(workspaceRoot);
    const roster: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const planned: Planned = this.plan(view, roster, request);
    if (!planned.ok || request.isDryRun) {
      return planned.ok ? { ok: true, plan: planned.plan } : planned;
    }

    const { plan, afterEntry } = planned;
    const created: StudioCreateResult = await this.dependencies.studio.create({
      workspaceRoot,
      kind: 'scene',
      slug: plan.slug,
      description: plan.event.what,
      shouldPropose: false,
      after: afterEntry.file.stem,
    });
    if (!created.ok) {
      const hint: string = created.kind === 'exists' ? ' (--name <slug> 로 다른 이름을 정해 주세요)' : '';
      return { ok: false, message: `${created.message}${hint}` };
    }

    const moved: Moved = await this.moveIntoScene(workspaceRoot, plan, created.key);
    return moved.ok
      ? { ok: true, plan, made: { created, isBeatWritten: moved.isBeatWritten } }
      : { ok: false, message: moved.message, createdStem: created.key };
  }

  private plan(view: ChronologyView, roster: SceneRoster, request: EventSceneRequest): Planned {
    const event: ChronologyEvent | undefined = view.chronology.events.find((candidate) => candidate.id === request.event);
    if (!view.exists || event === undefined) {
      return { ok: false, message: `연대기에 없는 사건입니다: ${request.event} (storyboard chronology show 로 사건 id 를 봅니다)` };
    }

    const placed: readonly Placed[] = placedScenes(roster, view);
    const chosen: SceneRosterEntry | string | undefined =
      request.after === undefined
        ? defaultAfter(placed, event)
        : roster.entries.find((entry) => entry.content.header.id === view.sceneIdOf(request.after ?? ''));
    if (chosen === undefined || typeof chosen === 'string') {
      return { ok: false, message: chosen ?? `씬이 없습니다: ${request.after ?? ''}` };
    }
    const slug: string = request.slug ?? event.id;
    const problem: string | undefined = isSceneSlug(slug)
      ? revealProblem(event, chosen, roster)
      : `씬 이름에는 번호를 쓰지 않습니다: ${slug} (--name <slug> 로 정해 주세요)`;
    if (problem !== undefined) {
      return { ok: false, message: problem };
    }

    const time: string = describeChronologyPoint(event.when);
    const isPast: boolean = isPastAt(event, placed.find(({ entry }) => entry === chosen));
    return {
      ok: true,
      afterEntry: chosen,
      plan: {
        event,
        slug,
        what: event.what,
        after: chosen.file.stem,
        when: describeChronologyWhen(event.when),
        isPast,
        cast: (event.who ?? []).map((id) => view.names.get(id) ?? id),
        ...(event.place === undefined ? {} : { place: view.names.get(event.place) ?? event.place }),
        ...(time.length === 0 ? {} : { time }),
        dropped: droppedLines(event, view),
      },
    };
  }

  private async moveIntoScene(workspaceRoot: StoryUri, plan: EventScenePlan, stem: string): Promise<Moved> {
    const { scenes, chronology } = this.dependencies;
    const entry: SceneRosterEntry | undefined = await scenes.find(workspaceRoot, stem);
    if (entry === undefined) {
      return { ok: false, message: `만든 씬을 찾지 못했습니다: ${stem}` };
    }
    const { event } = plan;
    const time: string = describeChronologyPoint(event.when);
    const isBeatWritten: boolean = entry.content.beats.length === 0;
    await scenes.rewriteContent(workspaceRoot, entry, {
      ...entry.content,
      beats: isBeatWritten ? [{ text: event.what }] : entry.content.beats,
      header: {
        ...entry.content.header,
        ...(event.who === undefined || event.who.length === 0 ? {} : { cast: event.who }),
        ...(event.place === undefined ? {} : { place: event.place }),
        ...(time.length === 0 ? {} : { time }),
      },
    });

    const moved: ChronologyEditResult = await chronology.moveEventToScene(
      workspaceRoot,
      event.id,
      entry.content.header.id,
      plan.isPast,
    );
    return moved.ok ? { ok: true, isBeatWritten } : { ok: false, message: moved.message };
  }
}
