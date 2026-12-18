import type { AiGateway } from '@storyboard/story-ai';
import type { ElementBundle, ProposedOffscreenEntry } from '@storyboard/story-contracts';
import type { BeatMove } from '@storyboard/story-drafts';
import { findCoveringEvents, listToldDayEvents } from '@storyboard/story-chronology';
import {
  ChronologyParseError,
  describeChronologyPoint,
  renderSceneBeat,
  type BeatTime,
  type ChronologyEvent,
  type OffscreenEntry,
  type SceneBeat,
  type SceneBeatDetail,
  type StoryChronology,
  type StoryUri,
} from '@storyboard/story-format';
import type {
  CardRoster,
  ICardRepository,
  IChronologyRepository,
  ISceneRepository,
  SceneRosterEntry,
} from '@storyboard/story-model';

import type { SceneBeatCastCard } from '#app/drafts/resolveSceneBeats';

export interface SceneOffscreenFillerDependencies {
  readonly aiGateway: AiGateway;
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
  readonly chronology: IChronologyRepository;
  readonly findMoves: (beats: readonly SceneBeat[]) => readonly BeatMove[];
}

export interface OffscreenFillRequest {
  readonly workspaceRoot: StoryUri;
  readonly stem: string;
  readonly beats: readonly SceneBeat[];
  readonly characters: readonly SceneBeatCastCard[];
}

export interface FilledOffscreen {
  readonly who: string;
  readonly beat: number;
  readonly doing: string;
  readonly place?: string;
}

export interface OffscreenFill {
  readonly beats: SceneBeat[];
  readonly filled: readonly FilledOffscreen[];
  readonly coveredByChronology: number;
  readonly open: number;
  readonly failure?: string;
}

interface OffscreenGap {
  readonly move: BeatMove;
  readonly start: number;
}

interface SceneOrder {
  readonly id: string;
  readonly order: number;
}

interface FillSetting {
  readonly sceneId: string | undefined;
  readonly readingOrder: readonly SceneOrder[];
  readonly chronology: StoryChronology | undefined;
  readonly bundles: readonly ElementBundle[];
  readonly characterOf: ReadonlyMap<string, string>;
  readonly placeOf: ReadonlyMap<string, string>;
  readonly nameOf: ReadonlyMap<string, string>;
}

const maximumDoingLength: number = 120;

function detailOf(beat: SceneBeat): SceneBeatDetail {
  return typeof beat === 'string' ? { text: beat } : beat;
}

function timeOf(beats: readonly SceneBeat[], beatNumber: number): BeatTime | undefined {
  const beat: SceneBeat | undefined = beats[beatNumber - 1];
  return beat === undefined || typeof beat === 'string' ? undefined : beat.time;
}

function refsOf(entries: readonly { readonly id: string; readonly name: string; readonly aliases?: readonly string[] }[]): ReadonlyMap<string, string> {
  return new Map(
    entries.flatMap((entry) => [entry.id, entry.name, ...(entry.aliases ?? [])].map((ref): [string, string] => [ref, entry.id])),
  );
}

function placeRefsOf(bundles: readonly ElementBundle[]): { id: string; name: string; aliases: string[] }[] {
  return bundles.flatMap((bundle) =>
    bundle.kind === 'background' && bundle.header.kind !== 'scene'
      ? [{ id: bundle.header.name, name: bundle.header.name, aliases: [bundle.header.slug, bundle.header.id] }]
      : [],
  );
}

function uuidOf(setting: FillSetting, slug: string): string {
  return setting.bundles.find((bundle) => bundle.header.slug === slug)?.header.id ?? slug;
}

function knownOf(proposal: ProposedOffscreenEntry, start: number, beatCount: number): boolean | number {
  return typeof proposal.known === 'number' ? (proposal.known > start && proposal.known <= beatCount ? proposal.known : false) : proposal.known;
}

function withEntry(beat: SceneBeat, entry: OffscreenEntry): SceneBeat | undefined {
  const detail: SceneBeatDetail = detailOf(beat);
  const isTaken: boolean =
    (detail.cast ?? []).includes(entry.who) || (detail.offscreen ?? []).some(({ who }) => who === entry.who);
  return isTaken ? undefined : { ...detail, offscreen: [...(detail.offscreen ?? []), entry] };
}

export class SceneOffscreenFiller {
  public constructor(private readonly dependencies: SceneOffscreenFillerDependencies) {}

  public async fill(request: OffscreenFillRequest): Promise<OffscreenFill> {
    const moves: readonly BeatMove[] = this.dependencies.findMoves(request.beats);
    if (moves.length === 0) {
      return { beats: [...request.beats], filled: [], coveredByChronology: 0, open: 0 };
    }

    const setting: FillSetting = await this.settingOf(request);
    const gaps: OffscreenGap[] = moves
      .map((move): OffscreenGap => ({ move, start: move.from.beat + 1 }))
      .filter((gap) => !this.isCovered(setting, request.beats, gap));
    const covered: number = moves.length - gaps.length;
    if (gaps.length === 0) {
      return { beats: [...request.beats], filled: [], coveredByChronology: covered, open: 0 };
    }

    try {
      const proposals: ProposedOffscreenEntry[] = await this.propose(request, setting, gaps);
      return { ...this.apply(request.beats, setting, gaps, proposals), coveredByChronology: covered };
    } catch (error) {
      return {
        beats: [...request.beats],
        filled: [],
        coveredByChronology: covered,
        open: gaps.length,
        failure: `화면 밖 항목을 채우지 못했습니다: ${String(error)}`,
      };
    }
  }

  private async settingOf(request: OffscreenFillRequest): Promise<FillSetting> {
    const { cards, scenes } = this.dependencies;
    const roster: CardRoster = await cards.loadRoster(request.workspaceRoot, ['character', 'background']);
    const entries: readonly SceneRosterEntry[] = (await scenes.loadRoster(request.workspaceRoot)).entries;
    const entry: SceneRosterEntry | undefined = entries.find(({ file }) => file.stem === request.stem);
    const places: { id: string; name: string; aliases: string[] }[] = placeRefsOf(roster.bundles);
    return {
      sceneId: entry?.content.header.id,
      readingOrder: entries.map(({ file, content }) => ({ id: content.header.id, order: file.order })),
      chronology: await this.readChronology(request.workspaceRoot),
      bundles: roster.bundles,
      characterOf: refsOf(request.characters),
      placeOf: refsOf(places),
      nameOf: new Map([
        ...request.characters.map((character): [string, string] => [character.id, character.name]),
        ...roster.bundles.flatMap((bundle): [string, string][] =>
          bundle.header.kind === 'scene' ? [] : [[bundle.header.id, bundle.header.name]],
        ),
      ]),
    };
  }

  private async readChronology(workspaceRoot: StoryUri): Promise<StoryChronology | undefined> {
    try {
      return await this.dependencies.chronology.read(workspaceRoot);
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return undefined;
      }
      throw error;
    }
  }

  private isCovered(setting: FillSetting, beats: readonly SceneBeat[], { move }: OffscreenGap): boolean {
    const from: BeatTime | undefined = timeOf(beats, move.from.beat);
    const to: BeatTime | undefined = timeOf(beats, move.to.beat);
    const covering: readonly ChronologyEvent[] =
      setting.sceneId === undefined
        ? []
        : findCoveringEvents(setting.chronology, setting.sceneId, {
            who: uuidOf(setting, move.character),
            ...(from === undefined ? {} : { from }),
            ...(to === undefined ? {} : { to }),
          });
    return covering.length > 0;
  }

  private async propose(
    request: OffscreenFillRequest,
    setting: FillSetting,
    gaps: readonly OffscreenGap[],
  ): Promise<ProposedOffscreenEntry[]> {
    const { aiGateway } = this.dependencies;
    const nameOf = (ref: string): string => setting.nameOf.get(ref) ?? ref;
    const cast: readonly string[] = request.characters.map((character) => uuidOf(setting, character.id));
    const told: readonly ChronologyEvent[] =
      setting.sceneId === undefined ? [] : listToldDayEvents(setting.chronology, setting.readingOrder, setting.sceneId, cast);

    return await aiGateway.createService(request.workspaceRoot).proposeSceneOffscreen(
      {
        characterNames: request.characters.map((character) => character.name),
        placeNames: [...new Set([...setting.placeOf.values()].map(nameOf))],
        beats: request.beats.map((beat, index) => `${index + 1}. ${renderSceneBeat(beat, nameOf).replace(/\n/g, ' ')}`),
        gaps: gaps.map(
          ({ move, start }) =>
            `- ${nameOf(move.character)}: 비트 ${start}부터 비트 ${move.to.beat - 1}까지 화면 밖 (앞: 비트 ${move.from.beat} ${nameOf(move.from.place)}, 다시 나옴: 비트 ${move.to.beat} ${nameOf(move.to.place)})`,
        ),
        knownEvents: told.map((event) =>
          [`-`, describeChronologyPoint(event.when), `${(event.who ?? []).map(nameOf).join(', ')}: ${event.what}`]
            .filter((part) => part.length > 0)
            .join(' '),
        ),
      },
      {
        providerId: aiGateway.getTaskProvider('sceneOffscreen'),
        attribution: { primary: { kind: 'scene', id: request.stem } },
      },
    );
  }

  private apply(
    beats: readonly SceneBeat[],
    setting: FillSetting,
    gaps: readonly OffscreenGap[],
    proposals: readonly ProposedOffscreenEntry[],
  ): Omit<OffscreenFill, 'coveredByChronology'> {
    const written: SceneBeat[] = [...beats];
    const filled: FilledOffscreen[] = [];
    const open: OffscreenGap[] = [...gaps];

    for (const proposal of proposals) {
      const who: string | undefined = setting.characterOf.get(proposal.who);
      const gap: OffscreenGap | undefined = open.find(({ move }) => move.character === who);
      const beat: SceneBeat | undefined = gap === undefined ? undefined : written[gap.start - 1];
      const place: string | undefined = proposal.place === undefined ? undefined : setting.placeOf.get(proposal.place);
      const doing: string = proposal.doing.slice(0, maximumDoingLength);
      const entry: OffscreenEntry | undefined =
        who === undefined || gap === undefined
          ? undefined
          : { who, ...(place === undefined ? {} : { place }), doing, known: knownOf(proposal, gap.start, beats.length), from: 'agent' };
      const changed: SceneBeat | undefined = beat === undefined || entry === undefined ? undefined : withEntry(beat, entry);
      if (gap === undefined || entry === undefined || changed === undefined) {
        continue;
      }

      written[gap.start - 1] = changed;
      open.splice(open.indexOf(gap), 1);
      filled.push({ who: entry.who, beat: gap.start, doing, ...(place === undefined ? {} : { place }) });
    }

    return { beats: written, filled, open: open.length };
  }
}
