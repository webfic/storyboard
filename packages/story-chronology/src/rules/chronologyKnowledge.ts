import { type ChronologyEvent } from '@storyboard/story-format';

import type { ChronologySceneSketch } from '#chronology/rules/chronologyTable';

export type SceneInReadingOrder = Pick<ChronologySceneSketch, 'id' | 'order'>;

function orderOf(scenes: readonly SceneInReadingOrder[], id: string): number | undefined {
  return scenes.find((scene) => scene.id === id)?.order;
}

export function isSecretAt(event: ChronologyEvent, scenes: readonly SceneInReadingOrder[], sceneId: string): boolean {
  if (event.reveal === undefined) {
    return false;
  }

  const reveal: number | undefined = orderOf(scenes, event.reveal);
  const current: number | undefined = orderOf(scenes, sceneId);
  return reveal === undefined || current === undefined || current < reveal;
}

function learnersBy(
  event: ChronologyEvent,
  scenes: readonly SceneInReadingOrder[],
  sceneId: string,
  isKnown: (at: number, current: number) => boolean,
): string[] {
  const current: number | undefined = orderOf(scenes, sceneId);
  return (event.learns ?? [])
    .filter(({ scene }) => {
      const at: number | undefined = orderOf(scenes, scene);
      return at !== undefined && current !== undefined && isKnown(at, current);
    })
    .map(({ who }) => who);
}

export function knowersAt(
  event: ChronologyEvent,
  scenes: readonly SceneInReadingOrder[],
  sceneId: string,
): ReadonlySet<string> {
  const first: readonly string[] = event.knows !== undefined && event.knows.length > 0 ? event.knows : (event.who ?? []);
  return new Set([...first, ...learnersBy(event, scenes, sceneId, (at, current) => at < current)]);
}

export function learnersHere(event: ChronologyEvent, sceneId: string): readonly string[] {
  return (event.learns ?? []).filter(({ scene }) => scene === sceneId).map(({ who }) => who);
}

export function learnersLater(
  event: ChronologyEvent,
  scenes: readonly SceneInReadingOrder[],
  sceneId: string,
): readonly string[] {
  return learnersBy(event, scenes, sceneId, (at, current) => at > current);
}

export function isInvolved(event: ChronologyEvent, cast: readonly string[]): boolean {
  const people: readonly string[] = [
    ...(event.who ?? []),
    ...(event.knows ?? []),
    ...(event.learns ?? []).map(({ who }) => who),
  ];
  return people.some((who) => cast.includes(who));
}

export function isToldAt(
  event: ChronologyEvent,
  scenes: readonly SceneInReadingOrder[],
  sceneId: string,
  cast: readonly string[],
): boolean {
  if (!isSecretAt(event, scenes, sceneId)) {
    return true;
  }

  const knowers: ReadonlySet<string> = knowersAt(event, scenes, sceneId);
  return event.tell === true && cast.some((who) => knowers.has(who));
}
