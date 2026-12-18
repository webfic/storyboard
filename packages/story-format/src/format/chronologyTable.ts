import type { SceneAnchor } from '#format/element/beatTime';
import type { Beat } from '#format/element/scene';
import type {
  ChronologyEvent,
  ChronologyOrigin,
  ChronologyScene,
  ChronologyWhen,
  StoryChronology,
} from '#format/format/chronology';
import { chronologyDayIndex, chronologyMinuteOfDay, describeChronologyPoint } from '#format/format/chronologyWhen';

export interface ChronologySceneSketch {
  readonly id: string;
  readonly order: number;
  readonly stem: string;
  readonly title: string;
  readonly cast: readonly string[];
  readonly place?: string;
  readonly anchors: readonly SceneAnchor[];
  readonly beats: readonly Beat[];
}

export interface ChronologyRow {
  readonly kind: 'scene' | 'event';
  readonly id: string;
  readonly dayIndex: number;
  readonly when: ChronologyWhen;
  readonly minute?: number;
  readonly what: string;
  readonly who: readonly string[];
  readonly place?: string;
  readonly order?: number;
  readonly aside?: 'past';
  readonly reveal?: string;
  readonly from: ChronologyOrigin;
}

export interface ChronologyTable {
  readonly rows: readonly ChronologyRow[];
  readonly unplaced: readonly ChronologySceneSketch[];
}

export function castOfScene(scene: Pick<ChronologySceneSketch, 'cast' | 'beats'>): readonly string[] {
  return [...new Set([...scene.cast, ...scene.beats.flatMap((beat) => beat.cast ?? [])])];
}

function sceneStartWhen(placement: ChronologyScene, anchors: readonly SceneAnchor[]): ChronologyWhen {
  const start: SceneAnchor | undefined = anchors.find(({ kind }) => kind === 'start');
  return {
    ...(placement.day === undefined ? {} : { day: placement.day + (start?.day ?? 1) - 1 }),
    ...(placement.before === undefined ? {} : { before: placement.before }),
    ...(start?.clock === undefined ? {} : { clock: start.clock }),
    ...(start?.part === undefined ? {} : { part: start.part }),
  };
}

function sceneRow(placement: ChronologyScene, scene: ChronologySceneSketch): ChronologyRow {
  const when: ChronologyWhen = sceneStartWhen(placement, scene.anchors);
  const minute: number | undefined = chronologyMinuteOfDay(when);
  return {
    kind: 'scene',
    id: scene.id,
    dayIndex: chronologyDayIndex(when),
    when,
    ...(minute === undefined ? {} : { minute }),
    what: scene.title,
    who: castOfScene(scene),
    ...(scene.place === undefined ? {} : { place: scene.place }),
    order: scene.order,
    ...(placement.aside === undefined ? {} : { aside: placement.aside }),
    from: placement.from,
  };
}

function eventRow(event: ChronologyEvent): ChronologyRow {
  const minute: number | undefined = chronologyMinuteOfDay(event.when);
  return {
    kind: 'event',
    id: event.id,
    dayIndex: chronologyDayIndex(event.when),
    when: event.when,
    ...(minute === undefined ? {} : { minute }),
    what: event.what,
    who: event.who ?? [],
    ...(event.place === undefined ? {} : { place: event.place }),
    ...(event.reveal === undefined ? {} : { reveal: event.reveal }),
    from: event.from,
  };
}

const unknownMinute: number = Number.MAX_SAFE_INTEGER;
const unknownTimeLabel: string = '때 모름';

function compareRows(left: ChronologyRow, right: ChronologyRow): number {
  return (
    left.dayIndex - right.dayIndex ||
    (left.minute ?? unknownMinute) - (right.minute ?? unknownMinute) ||
    (left.order ?? unknownMinute) - (right.order ?? unknownMinute)
  );
}

export function describeChronologyRowTime(row: ChronologyRow, rows: readonly ChronologyRow[]): string {
  const point: string = describeChronologyPoint(row.when);
  if (point.length > 0) {
    return point;
  }

  const isOrderedAfterTimedRows: boolean = rows.some(
    (other) => other.dayIndex === row.dayIndex && other.minute !== undefined,
  );
  return isOrderedAfterTimedRows ? unknownTimeLabel : '';
}

export function arrangeChronology(
  chronology: StoryChronology,
  scenes: readonly ChronologySceneSketch[],
): ChronologyTable {
  const byId: ReadonlyMap<string, ChronologySceneSketch> = new Map(scenes.map((scene) => [scene.id, scene]));
  const sceneRows: readonly ChronologyRow[] = chronology.scenes.flatMap((placement) => {
    const scene: ChronologySceneSketch | undefined = byId.get(placement.scene);
    return scene === undefined ? [] : [sceneRow(placement, scene)];
  });
  const placed: ReadonlySet<string> = new Set(chronology.scenes.map(({ scene }) => scene));

  return {
    rows: [...sceneRows, ...chronology.events.map(eventRow)].sort(compareRows),
    unplaced: scenes.filter(({ id }) => !placed.has(id)),
  };
}
