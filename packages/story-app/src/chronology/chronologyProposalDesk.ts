import type { AiGateway, StoryboardAiService } from '@storyboard/story-ai';
import {
  projectUsageAttribution,
  type ElementBundle,
  type ProposedChronology,
  type ProposedChronologyEvent,
  type ProposedScenePlacement,
} from '@storyboard/story-contracts';
import {
  chronologyProposalKey,
  describeChronologyProposal,
  orderChronologyProposals,
  reviseChronologyProposal,
  screenChronologyProposals,
  type ChronologyProposal,
  type ChronologyProposalBook,
  type ChronologyProposalRevision,
  type ChronologyProposalScreening,
  type ChronologyProposalStore,
  type SkippedChronologyProposal,
} from '@storyboard/story-chronology';
import {
  ChronologyParseError,
  describeChronologyDay,
  describeChronologyWhen,
  emptyChronology,
  isElementSlug,
  readChronologyWhen,
  describeBeatTime,
  type Beat,
  type ChronologyEvent,
  type ChronologyScene,
  type ChronologyWhenReading,
  type OutlineSynopsis,
  type StoryChronology,
  type StoryUri,
  type StoryboardProject,
} from '@storyboard/story-format';
import type {
  CardRoster,
  ICardRepository,
  IChronologyRepository,
  ISceneRepository,
  SceneRoster,
  SceneRosterEntry,
} from '@storyboard/story-model';

import { loadChronologyLookup, type ChronologyLookup } from '#app/chronology/chronologyLookup';
import { buildAgentEvent } from '#app/chronology/chronologyEventFields';
import type { ChronologyEditResult, IChronologyRecords } from '#app/chronology/chronologyView';

export interface ChronologyOutlineSource {
  loadSynopsis(workspaceRoot: StoryUri): Promise<OutlineSynopsis | undefined>;
  loadProject(workspaceRoot: StoryUri): Promise<StoryboardProject>;
}

export interface ChronologyProposalDeskDependencies {
  readonly chronology: IChronologyRepository;
  readonly scenes: ISceneRepository;
  readonly cards: ICardRepository;
  readonly outline: ChronologyOutlineSource;
  readonly store: ChronologyProposalStore;
  readonly aiGateway: AiGateway;
  readonly manager: Pick<IChronologyRecords, 'takeProposal'>;
}

export interface DescribedChronologyProposal {
  readonly proposal: ChronologyProposal;
  readonly line: string;
}

export interface SkippedChronologyLine {
  readonly line: string;
  readonly reason: SkippedChronologyProposal['reason'];
}

export type ChronologyProposalRun =
  | {
      readonly ok: true;
      readonly proposals: readonly DescribedChronologyProposal[];
      readonly skipped: readonly SkippedChronologyLine[];
      readonly unreadable: readonly string[];
      readonly replaced: number;
    }
  | { readonly ok: false; readonly message: string };

export type ChronologyProposalPreview =
  | {
      readonly ok: true;
      readonly scenes: number;
      readonly unplacedScenes: number;
      readonly characters: number;
      readonly places: number;
      readonly events: number;
      readonly pending: number;
    }
  | { readonly ok: false; readonly message: string };

export type ChronologyProposalDecision =
  | {
      readonly ok: true;
      readonly taken: readonly DescribedChronologyProposal[];
      readonly dropped: readonly DescribedChronologyProposal[];
      readonly failures: readonly string[];
      readonly remaining: number;
    }
  | { readonly ok: false; readonly message: string };

export type ChronologyProposalSelection = readonly string[] | 'all';

type ChronologyPromptInput = Parameters<StoryboardAiService['proposeChronology']>[0];

interface ProposalContext {
  readonly chronology: StoryChronology;
  readonly lookup: ChronologyLookup;
}

interface BuiltProposals {
  readonly proposals: readonly ChronologyProposal[];
  readonly unreadable: readonly string[];
}

const maximumStatements: number = 6;
const maximumBeats: number = 10;
const maximumLineLength: number = 100;
const maximumSummaryLength: number = 240;

function clip(text: string, length: number): string {
  const flat: string = text.replace(/\s+/g, ' ').trim();
  return flat.length <= length ? flat : `${flat.slice(0, length - 1)}…`;
}

function slugOf(raw: string | undefined): string | undefined {
  const slug: string | undefined = raw
    ?.toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug !== undefined && isElementSlug(slug) ? slug : undefined;
}

function uniqueId(base: string, taken: Set<string>): string {
  let id: string = base;
  for (let suffix: number = 2; taken.has(id); suffix += 1) {
    id = `${base}-${suffix}`;
  }
  taken.add(id);
  return id;
}

function cardLine(bundle: ElementBundle, nameOf: (id: string) => string): string {
  const statements: readonly string[] = bundle.statements
    .slice(0, maximumStatements)
    .map((statement) =>
      clip(`${statement.value}${statement.revealFrom === undefined ? '' : ` (밝혀지는 씬: ${nameOf(statement.revealFrom)})`}`, maximumLineLength),
    );
  const name: string = bundle.header.kind === 'scene' ? bundle.header.title : bundle.header.name;
  return `- ${bundle.header.slug}: ${name}${statements.length === 0 ? '' : ` — ${statements.join('; ')}`}`;
}

function beatLine(beat: Beat): string {
  const notes: readonly string[] = [
    ...(beat.time === undefined ? [] : [describeBeatTime(beat.time)]),
    ...(beat.aside === 'past' ? ['회상'] : beat.aside === 'meanwhile' ? ['같은 때 다른 곳'] : []),
  ];
  return notes.length === 0 ? beat.text : `${beat.text} (${notes.join(', ')})`;
}

function sceneLines(entry: SceneRosterEntry, context: ProposalContext): string[] {
  const nameOf = (id: string): string => context.lookup.names.get(id) ?? id;
  const { header, beats, summaryText } = entry.content;
  const placement: ChronologyScene | undefined = context.chronology.scenes.find(({ scene }) => scene === header.id);
  const head: string = [
    `- ${entry.file.stem} «${header.title}»`,
    ...(header.time === undefined ? [] : [`때: ${header.time}`]),
    ...((header.cast ?? []).length === 0 ? [] : [`인물: ${(header.cast ?? []).map(nameOf).join(', ')}`]),
    ...(header.place === undefined ? [] : [`장소: ${nameOf(header.place)}`]),
    `연대기: ${placement === undefined ? '놓이지 않음' : describeChronologyDay(placement)}`,
  ].join(' · ');
  return [
    head,
    ...(summaryText === undefined || summaryText.trim().length === 0 ? [] : [`  요약: ${clip(summaryText, maximumSummaryLength)}`]),
    ...beats
      .slice(0, maximumBeats)
      .map((beat, index) => `  ${index + 1}) ${clip(beatLine(beat), maximumLineLength)}`),
  ];
}

function chronologyLines(context: ProposalContext): string[] {
  const { chronology, lookup } = context;
  const nameOf = (id: string): string => lookup.names.get(id) ?? id;
  return [
    ...(chronology.dayOne === undefined ? [] : [`1일째: ${chronology.dayOne}`]),
    ...chronology.scenes.map((placement) => `씬 ${nameOf(placement.scene)}: ${describeChronologyDay(placement)}`),
    ...chronology.events.map(
      (event) => `사건 ${event.id}: ${describeChronologyWhen(event.when)}, ${(event.who ?? []).map(nameOf).join(', ')}: ${event.what}`,
    ),
  ];
}

function workLines(project: StoryboardProject, synopsis: OutlineSynopsis | undefined): string[] {
  return [
    `제목: ${project.name}`,
    ...(synopsis === undefined || synopsis.logline.trim().length === 0 ? [] : [`로그라인: ${clip(synopsis.logline, 300)}`]),
    ...(synopsis === undefined || synopsis.mainConflicts.length === 0
      ? []
      : [`주요 갈등: ${clip(synopsis.mainConflicts.join('; '), 300)}`]),
  ];
}

function buildPlacement(raw: ProposedScenePlacement, context: ProposalContext): ChronologyProposal | string {
  const scene: string | undefined = context.lookup.sceneIdOf(raw.scene);
  const reading: ChronologyWhenReading = readChronologyWhen(raw.when);
  if (scene === undefined) {
    return `씬이 없습니다: ${raw.scene}`;
  }
  if (!reading.ok) {
    return `${raw.scene}: ${reading.problem}`;
  }

  const { day, before } = reading.when;
  const stem: string = context.lookup.names.get(scene) ?? scene;
  return {
    kind: 'scene',
    id: `scene-${stem}`,
    placement: {
      scene,
      ...(day === undefined ? {} : { day }),
      ...(before === undefined ? {} : { before }),
      ...(raw.isPast ? { aside: 'past' } : {}),
      from: 'agent',
    },
    source: raw.source,
    why: raw.why,
  };
}

function buildEvent(raw: ProposedChronologyEvent, context: ProposalContext, taken: Set<string>): ChronologyProposal | string {
  const id: string = uniqueId(slugOf(raw.id) ?? 'event', taken);
  const built: ChronologyEvent | string = buildAgentEvent(
    id,
    {
      when: raw.when,
      what: raw.what,
      ...(raw.who.length === 0 ? {} : { who: raw.who }),
      ...(raw.place === undefined ? {} : { place: raw.place }),
      ...(raw.knows.length === 0 ? {} : { knows: raw.knows }),
      ...(raw.learns.length === 0 ? {} : { learns: raw.learns }),
      ...(raw.reveal === undefined ? {} : { reveal: raw.reveal }),
    },
    context.lookup,
  );
  if (typeof built === 'string') {
    taken.delete(id);
    return `${raw.what}: ${built}`;
  }

  return { kind: 'event', id, event: built, source: raw.source, why: raw.why };
}

function buildProposals(proposed: ProposedChronology, context: ProposalContext): BuiltProposals {
  const taken: Set<string> = new Set(['day-one', ...context.chronology.events.map(({ id }) => id)]);
  const built: readonly (ChronologyProposal | string)[] = [
    ...(proposed.dayOne === undefined
      ? []
      : [{ kind: 'day-one', id: 'day-one', dayOne: proposed.dayOne.text, source: proposed.dayOne.source, why: proposed.dayOne.why } satisfies ChronologyProposal]),
    ...proposed.scenes.map((raw) => buildPlacement(raw, context)),
    ...proposed.events.map((raw) => buildEvent(raw, context, taken)),
  ];

  return {
    proposals: built.filter((item): item is ChronologyProposal => typeof item !== 'string'),
    unreadable: built.filter((item): item is string => typeof item === 'string'),
  };
}

function selectProposals(
  pending: readonly ChronologyProposal[],
  selection: ChronologyProposalSelection,
): { readonly found: readonly ChronologyProposal[]; readonly missing: readonly string[] } {
  if (selection === 'all') {
    return { found: pending, missing: [] };
  }

  return {
    found: pending.filter(({ id }) => selection.includes(id)),
    missing: selection.filter((id) => !pending.some((proposal) => proposal.id === id)),
  };
}

export class ChronologyProposalDesk {
  public constructor(private readonly dependencies: ChronologyProposalDeskDependencies) {}

  public async preview(workspaceRoot: StoryUri): Promise<ChronologyProposalPreview> {
    const context: ProposalContext | string = await this.context(workspaceRoot);
    if (typeof context === 'string') {
      return { ok: false, message: context };
    }

    const placed: ReadonlySet<string> = new Set(context.chronology.scenes.map(({ scene }) => scene));
    const book: ChronologyProposalBook = await this.dependencies.store.read(workspaceRoot);
    return {
      ok: true,
      scenes: context.lookup.sketches.length,
      unplacedScenes: context.lookup.sketches.filter(({ id }) => !placed.has(id)).length,
      characters: context.lookup.characters.size,
      places: context.lookup.backgrounds.size,
      events: context.chronology.events.length,
      pending: book.pending.length,
    };
  }

  public async propose(workspaceRoot: StoryUri): Promise<ChronologyProposalRun> {
    const context: ProposalContext | string = await this.context(workspaceRoot);
    if (typeof context === 'string') {
      return { ok: false, message: context };
    }

    const { aiGateway } = this.dependencies;
    const proposed: ProposedChronology = await aiGateway
      .createService(workspaceRoot)
      .proposeChronology(await this.promptInput(workspaceRoot, context), {
        providerId: aiGateway.getTaskProvider('chronologyProposal'),
        attribution: projectUsageAttribution,
      });
    const built: BuiltProposals = buildProposals(proposed, context);
    const book: ChronologyProposalBook = await this.dependencies.store.read(workspaceRoot);
    const screened: ChronologyProposalScreening = screenChronologyProposals(built.proposals, context.chronology, book.dropped);
    await this.dependencies.store.write(workspaceRoot, { pending: screened.kept, dropped: book.dropped });

    return {
      ok: true,
      proposals: this.describeAll(screened.kept, context),
      skipped: screened.skipped.map(({ proposal, reason }) => ({ line: this.describe(proposal, context), reason })),
      unreadable: built.unreadable,
      replaced: book.pending.length,
    };
  }

  public async pending(workspaceRoot: StoryUri): Promise<readonly DescribedChronologyProposal[]> {
    const book: ChronologyProposalBook = await this.dependencies.store.read(workspaceRoot);
    if (book.pending.length === 0) {
      return [];
    }

    const context: ProposalContext | string = await this.context(workspaceRoot);
    return typeof context === 'string'
      ? book.pending.map((proposal) => ({ proposal, line: proposal.id }))
      : this.describeAll(book.pending, context);
  }

  public async take(
    workspaceRoot: StoryUri,
    selection: ChronologyProposalSelection,
    written?: string,
  ): Promise<ChronologyProposalDecision> {
    const book: ChronologyProposalBook = await this.dependencies.store.read(workspaceRoot);
    const { found, missing } = selectProposals(book.pending, selection);
    if (missing.length > 0 || (written !== undefined && found.length !== 1)) {
      return {
        ok: false,
        message: missing.length > 0 ? `받지 않은 제안 가운데 없습니다: ${missing.join(', ')}` : '고쳐서 받을 때는 제안 하나만 고릅니다.',
      };
    }

    const taken: ChronologyProposal[] = [];
    const entered: ChronologyProposal[] = [];
    const failures: string[] = [];
    for (const proposal of found) {
      const outcome: ChronologyProposalRevision = await this.takeOne(workspaceRoot, proposal, written);
      if (outcome.ok) {
        taken.push(proposal);
        entered.push(outcome.proposal);
      } else {
        failures.push(`${proposal.id}: ${outcome.problem}`);
      }
    }

    const pending: readonly ChronologyProposal[] = book.pending.filter((proposal) => !taken.includes(proposal));
    await this.dependencies.store.write(workspaceRoot, { pending, dropped: book.dropped });
    return { ok: true, taken: await this.describeLater(workspaceRoot, entered), dropped: [], failures, remaining: pending.length };
  }

  public async drop(workspaceRoot: StoryUri, selection: ChronologyProposalSelection): Promise<ChronologyProposalDecision> {
    const book: ChronologyProposalBook = await this.dependencies.store.read(workspaceRoot);
    const { found, missing } = selectProposals(book.pending, selection);
    if (missing.length > 0) {
      return { ok: false, message: `받지 않은 제안 가운데 없습니다: ${missing.join(', ')}` };
    }

    const described: readonly DescribedChronologyProposal[] = await this.describeLater(workspaceRoot, found);
    const pending: readonly ChronologyProposal[] = book.pending.filter((proposal) => !found.includes(proposal));
    const dropped: readonly string[] = [...new Set([...book.dropped, ...found.map(chronologyProposalKey)])];
    await this.dependencies.store.write(workspaceRoot, { pending, dropped });
    return { ok: true, taken: [], dropped: described, failures: [], remaining: pending.length };
  }

  private async takeOne(
    workspaceRoot: StoryUri,
    proposal: ChronologyProposal,
    written?: string,
  ): Promise<ChronologyProposalRevision> {
    const revised: ChronologyProposalRevision =
      written === undefined ? { ok: true, proposal } : reviseChronologyProposal(proposal, written);
    if (!revised.ok) {
      return revised;
    }

    const result: ChronologyEditResult = await this.dependencies.manager.takeProposal(workspaceRoot, revised.proposal);
    return result.ok ? revised : { ok: false, problem: result.message };
  }

  private async context(workspaceRoot: StoryUri): Promise<ProposalContext | string> {
    try {
      const chronology: StoryChronology = (await this.dependencies.chronology.read(workspaceRoot)) ?? emptyChronology;
      return { chronology, lookup: await loadChronologyLookup(this.dependencies, workspaceRoot) };
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return error.message;
      }
      throw error;
    }
  }

  private async promptInput(workspaceRoot: StoryUri, context: ProposalContext): Promise<ChronologyPromptInput> {
    const { scenes, cards, outline } = this.dependencies;
    const nameOf = (id: string): string => context.lookup.names.get(id) ?? id;
    const roster: SceneRoster = await scenes.loadRoster(workspaceRoot);
    const cardRoster: CardRoster = await cards.loadRoster(workspaceRoot, ['character', 'background']);
    const bundlesOf = (kind: ElementBundle['kind']): readonly ElementBundle[] =>
      cardRoster.bundles.filter((bundle) => bundle.kind === kind);

    return {
      work: workLines(await outline.loadProject(workspaceRoot), await outline.loadSynopsis(workspaceRoot)),
      characters: bundlesOf('character').map((bundle) => cardLine(bundle, nameOf)),
      places: bundlesOf('background').map((bundle) => cardLine(bundle, nameOf)),
      scenes: roster.entries.flatMap((entry) => sceneLines(entry, context)),
      chronology: chronologyLines(context),
    };
  }

  private describe(proposal: ChronologyProposal, context: ProposalContext): string {
    return describeChronologyProposal(proposal, (id) => context.lookup.names.get(id) ?? id, context.chronology.date);
  }

  private describeAll(proposals: readonly ChronologyProposal[], context: ProposalContext): DescribedChronologyProposal[] {
    const orderOf = (scene: string): number =>
      context.lookup.sketches.find(({ id }) => id === scene)?.order ?? Number.MAX_SAFE_INTEGER;
    return orderChronologyProposals(proposals, orderOf).map((proposal) => ({ proposal, line: this.describe(proposal, context) }));
  }

  private async describeLater(
    workspaceRoot: StoryUri,
    proposals: readonly ChronologyProposal[],
  ): Promise<DescribedChronologyProposal[]> {
    const context: ProposalContext | string = await this.context(workspaceRoot);
    return typeof context === 'string'
      ? proposals.map((proposal) => ({ proposal, line: proposal.id }))
      : this.describeAll(proposals, context);
  }
}
