import type { BeatTime } from '#format/element/beatTime';
import { minuteRangeOf } from '#format/format/beatTimetable';
import type { ChronologyEvent, ChronologyScene, StoryChronology } from '#format/format/chronology';
import { isToldAt, type SceneInReadingOrder } from '#format/format/chronologyKnowledge';

export interface OffscreenSpan {
  readonly who: string;
  readonly from?: BeatTime;
  readonly to?: BeatTime;
}

interface MinuteSpan {
  readonly earliest: number;
  readonly latest: number;
}

function placedDayOf(chronology: StoryChronology, sceneId: string): number | undefined {
  const placement: ChronologyScene | undefined = chronology.scenes.find(({ scene }) => scene === sceneId);
  return placement?.aside === undefined ? placement?.day : undefined;
}

function spanOf(from: BeatTime | undefined, to: BeatTime | undefined): MinuteSpan | undefined {
  const start: string | undefined = from?.clock ?? from?.part;
  const end: string | undefined = to?.clock ?? to?.part;
  if (from === undefined || to === undefined || start === undefined || end === undefined) {
    return undefined;
  }

  return { earliest: minuteRangeOf(from.day, start).earliest, latest: minuteRangeOf(to.day, end).latest };
}

function eventSpanOf(event: ChronologyEvent, placedDay: number): MinuteSpan | undefined {
  const { day, clock, part, until } = event.when;
  const point: string | undefined = clock ?? part;
  const sceneDay: number | undefined = day === undefined ? undefined : day - placedDay + 1;
  if (sceneDay === undefined || sceneDay < 1 || point === undefined) {
    return undefined;
  }

  const start: MinuteSpan = minuteRangeOf(sceneDay, point);
  return until === undefined ? start : { earliest: start.earliest, latest: minuteRangeOf(sceneDay, until).latest };
}

export function findCoveringEvents(
  chronology: StoryChronology | undefined,
  sceneId: string,
  span: OffscreenSpan,
): ChronologyEvent[] {
  const placedDay: number | undefined = chronology === undefined ? undefined : placedDayOf(chronology, sceneId);
  const absence: MinuteSpan | undefined = spanOf(span.from, span.to);
  if (chronology === undefined || placedDay === undefined || absence === undefined) {
    return [];
  }

  return chronology.events.filter((event) => {
    const during: MinuteSpan | undefined = eventSpanOf(event, placedDay);
    const isTheirs: boolean = (event.who ?? []).includes(span.who);
    return isTheirs && during !== undefined && during.earliest <= absence.latest && absence.earliest <= during.latest;
  });
}

export function listToldDayEvents(
  chronology: StoryChronology | undefined,
  scenes: readonly SceneInReadingOrder[],
  sceneId: string,
  cast: readonly string[],
): ChronologyEvent[] {
  const placedDay: number | undefined = chronology === undefined ? undefined : placedDayOf(chronology, sceneId);
  if (chronology === undefined || placedDay === undefined) {
    return [];
  }

  return chronology.events.filter(
    (event) =>
      event.when.day === placedDay &&
      isToldAt(event, scenes, sceneId, cast) &&
      (event.who ?? []).some((who) => cast.includes(who)),
  );
}
