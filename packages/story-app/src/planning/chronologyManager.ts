import {
  ChronologyParseError,
  arrangeChronology,
  emptyChronology,
  findChronologyIssues,
  readChronologyWhen,
  type ChronologyEvent,
  type ChronologyFinding,
  type ChronologyLearning,
  type ChronologyProposal,
  type ChronologyScene,
  type ChronologyTable,
  type ChronologyWhenReading,
  type StoryChronology,
  type StoryUri,
  isElementSlug,
} from '@storyboard/story-format';
import type { IChronologyRepository, ICardRepository, ISceneRepository } from '@storyboard/story-model';
import { loadChronologyLookup, type ChronologyLookup } from '#app/planning/chronologyLookup';

export interface ChronologyManagerDependencies {
  readonly chronology: IChronologyRepository;
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
}

export interface ChronologyView {
  readonly exists: boolean;
  readonly chronology: StoryChronology;
  readonly table: ChronologyTable;
  readonly findings: readonly ChronologyFinding[];
  readonly names: ReadonlyMap<string, string>;
  readonly characterIdOf: (reference: string) => string | undefined;
  readonly sceneIdOf: (reference: string) => string | undefined;
}

export type ChronologyEditResult =
  | { readonly ok: true; readonly view: ChronologyView }
  | { readonly ok: false; readonly message: string };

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

export interface ChronologyFrame {
  readonly dayOne?: string;
  readonly date?: string;
}

type Built<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

type ChronologyChange = (chronology: StoryChronology, lookup: ChronologyLookup) => Built<StoryChronology>;

function fail<T>(message: string): Built<T> {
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

function completeEvent(id: string, fields: Partial<ChronologyEvent>, from: ChronologyEvent['from']): ChronologyEvent | undefined {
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

function resolveEventFields(fields: ChronologyEventFields, lookup: ChronologyLookup): Built<Partial<ChronologyEvent>> {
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

function takeProposal(proposal: ChronologyProposal): ChronologyChange {
  return (chronology, lookup) => {
    switch (proposal.kind) {
      case 'day-one':
        return chronology.dayOne === undefined
          ? { ok: true, value: { ...chronology, dayOne: proposal.dayOne } }
          : fail(`1일째가 이미 적혀 있습니다: ${chronology.dayOne}`);
      case 'scene': {
        const { placement } = proposal;
        if (!lookup.sketches.some(({ id }) => id === placement.scene)) {
          return fail(`씬이 없습니다: ${placement.scene}`);
        }
        return chronology.scenes.some(({ scene }) => scene === placement.scene)
          ? fail(`이미 연대기에 놓인 씬입니다: ${lookup.names.get(placement.scene) ?? placement.scene}`)
          : { ok: true, value: { ...chronology, scenes: orderPlacements([...chronology.scenes, placement], lookup) } };
      }
      case 'event':
        return chronology.events.some(({ id }) => id === proposal.event.id)
          ? fail(`이미 있는 사건입니다: ${proposal.event.id}`)
          : { ok: true, value: { ...chronology, events: [...chronology.events, proposal.event] } };
    }
  };
}

function placeScene(reference: string, whenText: string, isPast: boolean): ChronologyChange {
  return (chronology, lookup) => {
    const scene: string | undefined = lookup.sceneIdOf(reference);
    const reading: ChronologyWhenReading = readChronologyWhen(whenText);
    if (scene === undefined) {
      return fail(`씬이 없습니다: ${reference}`);
    }
    if (!reading.ok) {
      return fail(reading.problem);
    }
    if (reading.when.clock !== undefined || reading.when.part !== undefined) {
      return fail('연대기에는 씬의 날만 적습니다. 씬이 시작하는 때는 씬 카드에 적어 주세요 (storyboard scene plot).');
    }

    const { day, before } = reading.when;
    const placement: ChronologyScene = {
      scene,
      ...(day === undefined ? {} : { day }),
      ...(before === undefined ? {} : { before }),
      ...(isPast ? { aside: 'past' } : {}),
      from: 'author',
    };
    const others: readonly ChronologyScene[] = chronology.scenes.filter((entry) => entry.scene !== scene);
    return { ok: true, value: { ...chronology, scenes: orderPlacements([...others, placement], lookup) } };
  };
}

function orderPlacements(placements: readonly ChronologyScene[], lookup: ChronologyLookup): ChronologyScene[] {
  const orderOf = (scene: string): number =>
    lookup.sketches.find((sketch) => sketch.id === scene)?.order ?? Number.MAX_SAFE_INTEGER;
  return [...placements].sort((left, right) => orderOf(left.scene) - orderOf(right.scene));
}

function unplaceScene(reference: string): ChronologyChange {
  return (chronology, lookup) => {
    const scene: string | undefined = lookup.sceneIdOf(reference) ?? reference;
    const scenes: readonly ChronologyScene[] = chronology.scenes.filter((entry) => entry.scene !== scene);
    return scenes.length === chronology.scenes.length
      ? fail(`연대기에 놓이지 않은 씬입니다: ${reference}`)
      : { ok: true, value: { ...chronology, scenes } };
  };
}

function addEvent(id: string, fields: ChronologyEventFields, from: ChronologyEvent['from']): ChronologyChange {
  return (chronology, lookup) => {
    if (!isElementSlug(id)) {
      return fail(`사건 id 는 영소문자·숫자·하이픈으로 적습니다: ${id}`);
    }
    if (chronology.events.some((event) => event.id === id)) {
      return fail(`이미 있는 사건입니다: ${id} (고치려면 storyboard chronology event set)`);
    }
    const resolved: Built<Partial<ChronologyEvent>> = resolveEventFields(fields, lookup);
    const event: ChronologyEvent | undefined = resolved.ok ? completeEvent(id, resolved.value, from) : undefined;
    if (!resolved.ok) {
      return fail(resolved.message);
    }

    return event === undefined
      ? fail('새 사건에는 --when 과 --what 이 있어야 합니다.')
      : { ok: true, value: { ...chronology, events: [...chronology.events, event] } };
  };
}

function changeEvent(id: string, fields: ChronologyEventFields): ChronologyChange {
  return (chronology, lookup) => {
    const resolved: Built<Partial<ChronologyEvent>> = resolveEventFields(fields, lookup);
    if (!chronology.events.some((event) => event.id === id)) {
      return fail(`연대기에 없는 사건입니다: ${id}`);
    }
    if (!resolved.ok) {
      return fail(resolved.message);
    }

    const events: ChronologyEvent[] = chronology.events.map(
      (event): ChronologyEvent => (event.id === id ? { ...event, ...resolved.value, from: 'author' } : event),
    );
    return { ok: true, value: { ...chronology, events } };
  };
}

function removeEvent(id: string): ChronologyChange {
  return (chronology) => {
    const events: readonly ChronologyEvent[] = chronology.events.filter((event) => event.id !== id);
    return events.length === chronology.events.length
      ? fail(`연대기에 없는 사건입니다: ${id}`)
      : { ok: true, value: { ...chronology, events } };
  };
}

function moveEventToScene(id: string, scene: string, isPast: boolean): ChronologyChange {
  return (chronology, lookup) => {
    const event: ChronologyEvent | undefined = chronology.events.find((candidate) => candidate.id === id);
    if (event === undefined) {
      return fail(`연대기에 없는 사건입니다: ${id}`);
    }
    if (!lookup.sketches.some((sketch) => sketch.id === scene) || chronology.scenes.some((entry) => entry.scene === scene)) {
      return fail(`사건을 옮길 씬이 없거나 이미 연대기에 놓였습니다: ${lookup.names.get(scene) ?? scene}`);
    }

    const { day, before } = event.when;
    const placement: ChronologyScene = {
      scene,
      ...(day === undefined ? {} : { day }),
      ...(before === undefined ? {} : { before }),
      ...(isPast ? { aside: 'past' } : {}),
      from: event.from,
    };
    return {
      ok: true,
      value: {
        ...chronology,
        scenes: orderPlacements([...chronology.scenes, placement], lookup),
        events: chronology.events.filter((candidate) => candidate.id !== id),
      },
    };
  };
}

function setFrame(frame: ChronologyFrame): ChronologyChange {
  return (chronology) => ({ ok: true, value: { ...chronology, ...frame } });
}

export class ChronologyManager {
  public constructor(private readonly dependencies: ChronologyManagerDependencies) {}

  public async view(workspaceRoot: StoryUri): Promise<ChronologyView> {
    const stored: StoryChronology | undefined = await this.dependencies.chronology.read(workspaceRoot);
    const lookup: ChronologyLookup = await loadChronologyLookup(this.dependencies, workspaceRoot);
    return this.viewOf(stored ?? emptyChronology, lookup, stored !== undefined);
  }

  public placeScene(workspaceRoot: StoryUri, scene: string, when: string, isPast: boolean): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, placeScene(scene, when, isPast));
  }

  public unplaceScene(workspaceRoot: StoryUri, scene: string): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, unplaceScene(scene));
  }

  public setFrame(workspaceRoot: StoryUri, frame: ChronologyFrame): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, setFrame(frame));
  }

  public addEvent(
    workspaceRoot: StoryUri,
    id: string,
    fields: ChronologyEventFields,
    from: ChronologyEvent['from'] = 'author',
  ): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, addEvent(id, fields, from));
  }

  public changeEvent(workspaceRoot: StoryUri, id: string, fields: ChronologyEventFields): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, changeEvent(id, fields));
  }

  public moveEventToScene(workspaceRoot: StoryUri, id: string, scene: string, isPast: boolean): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, moveEventToScene(id, scene, isPast));
  }

  public removeEvent(workspaceRoot: StoryUri, id: string): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, removeEvent(id));
  }

  public takeProposal(workspaceRoot: StoryUri, proposal: ChronologyProposal): Promise<ChronologyEditResult> {
    return this.change(workspaceRoot, takeProposal(proposal));
  }

  private viewOf(chronology: StoryChronology, lookup: ChronologyLookup, exists: boolean): ChronologyView {
    return {
      exists,
      chronology,
      table: arrangeChronology(chronology, lookup.sketches),
      findings: findChronologyIssues({ chronology, scenes: lookup.sketches, ...lookup }),
      names: lookup.names,
      characterIdOf: lookup.characterIdOf,
      sceneIdOf: lookup.sceneIdOf,
    };
  }

  private async change(workspaceRoot: StoryUri, change: ChronologyChange): Promise<ChronologyEditResult> {
    try {
      return await this.applyChange(workspaceRoot, change);
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return { ok: false, message: error.message };
      }
      throw error;
    }
  }

  private async applyChange(workspaceRoot: StoryUri, change: ChronologyChange): Promise<ChronologyEditResult> {
    const stored: StoryChronology = (await this.dependencies.chronology.read(workspaceRoot)) ?? emptyChronology;
    const lookup: ChronologyLookup = await loadChronologyLookup(this.dependencies, workspaceRoot);
    const changed: Built<StoryChronology> = change(stored, lookup);
    if (!changed.ok) {
      return changed;
    }

    await this.dependencies.chronology.write(workspaceRoot, changed.value);
    return { ok: true, view: this.viewOf(changed.value, lookup, true) };
  }
}
