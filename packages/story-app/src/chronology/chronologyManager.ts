import type { AiGateway } from '@storyboard/story-ai';
import {
  arrangeChronology,
  findChronologyIssues,
  type ChronologyProposal,
  type ChronologyProposalStore,
} from '@storyboard/story-chronology';
import {
  ChronologyParseError,
  emptyChronology,
  readChronologyWhen,
  type ChronologyEvent,
  type ChronologyScene,
  type ChronologyWhenReading,
  type StoryChronology,
  type StoryUri,
  isElementSlug,
} from '@storyboard/story-format';
import type { IChronologyRepository, ICardRepository, ISceneRepository } from '@storyboard/story-model';
import { ChronologyBoardMaker } from '#app/chronology/chronologyBoardMaker';
import {
  completeEvent,
  fail,
  resolveEventFields,
  type Built,
  type ChronologyEventFields,
} from '#app/chronology/chronologyEventFields';
import { loadChronologyLookup, type ChronologyLookup } from '#app/chronology/chronologyLookup';
import { ChronologyProposalDesk, type ChronologyOutlineSource } from '#app/chronology/chronologyProposalDesk';
import type { ChronologyEditResult, ChronologyView, IChronologyRecords } from '#app/chronology/chronologyView';
import { EventSceneMaker, type EventSceneMakerDependencies } from '#app/chronology/eventSceneMaker';

export interface ChronologyManagerDependencies {
  readonly chronology: IChronologyRepository;
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
  readonly outline: ChronologyOutlineSource;
  readonly proposalStore: ChronologyProposalStore;
  readonly aiGateway: AiGateway;
  readonly studio: EventSceneMakerDependencies['studio'];
}

export interface ChronologyFrame {
  readonly dayOne?: string;
  readonly date?: string;
}

type ChronologyChange = (chronology: StoryChronology, lookup: ChronologyLookup) => Built<StoryChronology>;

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

export class ChronologyManager implements IChronologyRecords {
  public readonly proposals: ChronologyProposalDesk;
  public readonly eventScenes: EventSceneMaker;
  public readonly board: ChronologyBoardMaker;

  public constructor(private readonly dependencies: ChronologyManagerDependencies) {
    const { chronology, scenes, cards, outline, proposalStore, aiGateway, studio } = dependencies;
    this.proposals = new ChronologyProposalDesk({ chronology, scenes, cards, outline, store: proposalStore, aiGateway, manager: this });
    this.eventScenes = new EventSceneMaker({ chronology: this, scenes, studio });
    this.board = new ChronologyBoardMaker({ chronology: this, scenes, cards });
  }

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
