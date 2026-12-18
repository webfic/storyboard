import { readChronologyWhen, type ChronologyEvent, type ChronologyLearning, type ChronologyWhenReading } from '@storyboard/story-format';

import type { ChronologyLookup } from '#app/chronology/chronologyLookup';

export interface ChronologyEventFields {
  readonly when?: string;
  readonly what?: string;
  readonly who?: readonly string[];
  readonly place?: string;
  readonly knows?: readonly string[];
  readonly learns?: readonly string[];
  readonly reveal?: string;
  readonly tell?: boolean;
}

export type Built<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

export function fail<T>(message: string): Built<T> {
  return { ok: false, message };
}

function resolveAll(
  references: readonly string[],
  resolve: (reference: string) => string | undefined,
  missingMessage: string,
): Built<string[]> {
  const missing: string | undefined = references.find((reference) => resolve(reference) === undefined);
  const ids: string[] = references.flatMap((reference) => resolve(reference) ?? []);
  return missing === undefined ? { ok: true, value: ids } : fail(`${missingMessage}: ${missing}`);
}

export function completeEvent(id: string, fields: Partial<ChronologyEvent>, from: ChronologyEvent['from']): ChronologyEvent | undefined {
  const { when, what, ...rest } = fields;
  return when === undefined || what === undefined ? undefined : { ...rest, id, when, what, from };
}

function resolveLearnings(references: readonly string[], lookup: ChronologyLookup): Built<ChronologyLearning[]> {
  const learnings: ChronologyLearning[] = [];
  for (const reference of references) {
    const separator: number = reference.lastIndexOf('@');
    const who: string | undefined = lookup.characterIdOf(reference.slice(0, separator));
    const scene: string | undefined = lookup.sceneIdOf(reference.slice(separator + 1));
    if (separator <= 0 || who === undefined || scene === undefined) {
      return fail(`알게 되는 인물과 씬을 «인물@씬»으로 적어 주세요: ${reference}`);
    }
    learnings.push({ who, scene });
  }

  return { ok: true, value: learnings };
}

function resolvePeople(fields: ChronologyEventFields, lookup: ChronologyLookup): Built<Partial<ChronologyEvent>> {
  const who: Built<string[]> = resolveAll(fields.who ?? [], lookup.characterIdOf, '인물 카드가 없습니다');
  const knows: Built<string[]> = resolveAll(fields.knows ?? [], lookup.characterIdOf, '인물 카드가 없습니다');
  const learns: Built<ChronologyLearning[]> = resolveLearnings(fields.learns ?? [], lookup);
  const failed: Built<unknown> | undefined = [who, knows, learns].find((built) => !built.ok);
  if (failed !== undefined && !failed.ok) {
    return fail(failed.message);
  }

  return {
    ok: true,
    value: {
      ...(fields.who === undefined || !who.ok ? {} : { who: who.value }),
      ...(fields.knows === undefined || !knows.ok ? {} : { knows: knows.value }),
      ...(fields.learns === undefined || !learns.ok ? {} : { learns: learns.value }),
    },
  };
}

export function resolveEventFields(fields: ChronologyEventFields, lookup: ChronologyLookup): Built<Partial<ChronologyEvent>> {
  const reading: ChronologyWhenReading | undefined =
    fields.when === undefined ? undefined : readChronologyWhen(fields.when);
  const reveal: string | undefined = fields.reveal === undefined ? undefined : lookup.sceneIdOf(fields.reveal);
  if (reading !== undefined && !reading.ok) {
    return fail(reading.problem);
  }
  if (fields.reveal !== undefined && reveal === undefined) {
    return fail(`씬이 없습니다: ${fields.reveal}`);
  }

  const people: Built<Partial<ChronologyEvent>> = resolvePeople(fields, lookup);
  return !people.ok
    ? people
    : {
        ok: true,
        value: {
          ...people.value,
          ...(reading === undefined ? {} : { when: reading.when }),
          ...(fields.what === undefined ? {} : { what: fields.what }),
          ...(fields.place === undefined ? {} : { place: lookup.placeOf(fields.place) }),
          ...(reveal === undefined ? {} : { reveal }),
          ...(fields.tell === undefined ? {} : { tell: fields.tell }),
        },
      };
}

export function buildAgentEvent(id: string, fields: ChronologyEventFields, lookup: ChronologyLookup): ChronologyEvent | string {
  const resolved: Built<Partial<ChronologyEvent>> = resolveEventFields(fields, lookup);
  if (!resolved.ok) {
    return resolved.message;
  }

  return completeEvent(id, resolved.value, 'agent') ?? '사건에는 때와 무슨 일인지가 있어야 합니다.';
}
