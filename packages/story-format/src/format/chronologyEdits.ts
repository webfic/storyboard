import type { RemovedSceneNeighbours } from '#format/element/statementSceneWindow';
import type { ChronologyEvent, ChronologyLearning, StoryChronology } from '#format/format/chronology';

export interface ChronologyRemoval {
  readonly chronology: StoryChronology;
  readonly events: readonly string[];
}

function withoutCard(event: ChronologyEvent, cardId: string): ChronologyEvent {
  const { who, knows, learns, place, ...rest } = event;
  const keptWho: readonly string[] = (who ?? []).filter((id) => id !== cardId);
  const keptKnows: readonly string[] = (knows ?? []).filter((id) => id !== cardId);
  const keptLearns: readonly ChronologyLearning[] = (learns ?? []).filter((learning) => learning.who !== cardId);
  return {
    ...rest,
    ...(keptWho.length === 0 ? {} : { who: keptWho }),
    ...(place === undefined || place === cardId ? {} : { place }),
    ...(keptKnows.length === 0 ? {} : { knows: keptKnows }),
    ...(keptLearns.length === 0 ? {} : { learns: keptLearns }),
  };
}

function mentionsCard(event: ChronologyEvent, cardId: string): boolean {
  return (
    event.place === cardId ||
    [...(event.who ?? []), ...(event.knows ?? []), ...(event.learns ?? []).map(({ who }) => who)].includes(cardId)
  );
}

export function removeCardFromChronology(chronology: StoryChronology, cardId: string): ChronologyRemoval | undefined {
  const touched: readonly string[] = chronology.events.filter((event) => mentionsCard(event, cardId)).map(({ id }) => id);
  if (touched.length === 0) {
    return undefined;
  }

  return {
    chronology: {
      ...chronology,
      events: chronology.events.map((event) => (touched.includes(event.id) ? withoutCard(event, cardId) : event)),
    },
    events: touched,
  };
}

function moveScene(scene: string, removedSceneId: string, neighbours: RemovedSceneNeighbours): string {
  return scene === removedSceneId ? (neighbours.next ?? neighbours.previous ?? scene) : scene;
}

function retargetEvent(event: ChronologyEvent, removedSceneId: string, neighbours: RemovedSceneNeighbours): ChronologyEvent {
  const { reveal, learns, ...rest } = event;
  return {
    ...rest,
    ...(reveal === undefined ? {} : { reveal: moveScene(reveal, removedSceneId, neighbours) }),
    ...(learns === undefined
      ? {}
      : { learns: learns.map(({ who, scene }) => ({ who, scene: moveScene(scene, removedSceneId, neighbours) })) }),
  };
}

function pointsAtScene(event: ChronologyEvent, sceneId: string): boolean {
  return event.reveal === sceneId || (event.learns ?? []).some(({ scene }) => scene === sceneId);
}

export function removeSceneFromChronology(
  chronology: StoryChronology,
  removedSceneId: string,
  neighbours: RemovedSceneNeighbours,
): ChronologyRemoval | undefined {
  const touched: readonly string[] = chronology.events
    .filter((event) => pointsAtScene(event, removedSceneId))
    .map(({ id }) => id);
  const scenes: StoryChronology['scenes'] = chronology.scenes.filter(({ scene }) => scene !== removedSceneId);
  if (touched.length === 0 && scenes.length === chronology.scenes.length) {
    return undefined;
  }

  return {
    chronology: {
      ...chronology,
      scenes,
      events: chronology.events.map((event) =>
        touched.includes(event.id) ? retargetEvent(event, removedSceneId, neighbours) : event,
      ),
    },
    events: touched,
  };
}
