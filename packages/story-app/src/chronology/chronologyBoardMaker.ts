import type {
  ChronologyBoard,
  ChronologyBoardDay,
  ChronologyBoardFinding,
  ChronologyBoardItem,
  ChronologyBoardPerson,
  ChronologyBoardPlace,
  ChronologyBoardScene,
} from '@storyboard/story-contracts';
import {
  describeChronologyRowTime,
  isChronologyConflict,
  type ChronologyFinding,
  type ChronologyRow,
} from '@storyboard/story-chronology';
import {
  ChronologyParseError,
  STORYBOARD_RELATIVE_PATHS,
  bundleFileRelativePath,
  describeChronologyDay,
  type StoryUri,
} from '@storyboard/story-format';
import type { CardRoster, ICardRepository, ISceneRepository, SceneRoster } from '@storyboard/story-model';
import type { ChronologyView, IChronologyRecords } from '#app/chronology/chronologyView';
import { describeChronologyFinding } from '#app/chronology/chronologyFindingText';

export interface ChronologyBoardMakerDependencies {
  readonly chronology: Pick<IChronologyRecords, 'view'>;
  readonly scenes: Pick<ISceneRepository, 'loadRoster'>;
  readonly cards: Pick<ICardRepository, 'loadRoster'>;
}

export type ChronologyBoardResult =
  | { readonly ok: true; readonly board: ChronologyBoard }
  | { readonly ok: false; readonly message: string };

function placeOf(id: string, view: ChronologyView, paths: ReadonlyMap<string, string>): ChronologyBoardPlace {
  const path: string | undefined = paths.get(id);
  return { name: view.names.get(id) ?? id, ...(path === undefined ? {} : { path }) };
}

function itemOf(row: ChronologyRow, view: ChronologyView, paths: ReadonlyMap<string, string>): ChronologyBoardItem {
  const path: string | undefined = row.kind === 'scene' ? paths.get(row.id) : undefined;
  const revealedIn: string | undefined = row.reveal === undefined ? undefined : (view.names.get(row.reveal) ?? row.reveal);
  return {
    kind: row.kind,
    id: row.kind === 'scene' ? (view.names.get(row.id) ?? row.id) : row.id,
    title: row.what,
    time: describeChronologyRowTime(row, view.table.rows),
    who: [...row.who],
    ...(row.place === undefined ? {} : { place: placeOf(row.place, view, paths) }),
    isFlashback: row.aside === 'past',
    isAgent: row.from === 'agent',
    ...(revealedIn === undefined ? {} : { revealedIn }),
    ...(path === undefined ? {} : { path }),
  };
}

function daysOf(view: ChronologyView, paths: ReadonlyMap<string, string>): ChronologyBoardDay[] {
  const days: ChronologyBoardDay[] = [];
  for (const row of view.table.rows) {
    const label: string = describeChronologyDay(row.when, view.chronology.date);
    const last: ChronologyBoardDay | undefined = days.at(-1);
    const day: ChronologyBoardDay = last?.label === label ? last : { label, items: [] };
    if (day !== last) {
      days.push(day);
    }
    day.items.push(itemOf(row, view, paths));
  }
  return days;
}

function peopleOf(view: ChronologyView, paths: ReadonlyMap<string, string>): ChronologyBoardPerson[] {
  const ids: readonly string[] = [...new Set(view.table.rows.flatMap((row) => row.who))];
  return ids.map((id): ChronologyBoardPerson => {
    const path: string | undefined = paths.get(id);
    return { id, name: view.names.get(id) ?? id, ...(path === undefined ? {} : { path }) };
  });
}

function findingsOf(view: ChronologyView): ChronologyBoardFinding[] {
  const conflicts: readonly ChronologyFinding[] = view.findings.filter(isChronologyConflict);
  const looks: readonly ChronologyFinding[] = view.findings.filter((finding) => !isChronologyConflict(finding));
  return [
    ...conflicts.map((finding): ChronologyBoardFinding => ({ isConflict: true, message: describeChronologyFinding(finding, view.names) })),
    ...looks.map((finding): ChronologyBoardFinding => ({ isConflict: false, message: describeChronologyFinding(finding, view.names) })),
  ];
}

function boardOf(view: ChronologyView, paths: ReadonlyMap<string, string>): ChronologyBoard {
  const { dayOne, date } = view.chronology;
  const unplaced: ChronologyBoardScene[] = view.table.unplaced.map(({ id, stem, title }) => ({
    stem,
    title,
    path: paths.get(id) ?? '',
  }));
  return {
    exists: view.exists,
    ...(dayOne === undefined ? {} : { dayOne }),
    ...(date === undefined ? {} : { date }),
    days: daysOf(view, paths),
    people: peopleOf(view, paths),
    unplaced,
    findings: findingsOf(view),
    chronologyPath: STORYBOARD_RELATIVE_PATHS.chronology,
  };
}

export class ChronologyBoardMaker {
  public constructor(private readonly dependencies: ChronologyBoardMakerDependencies) {}

  public async make(workspaceRoot: StoryUri): Promise<ChronologyBoardResult> {
    let view: ChronologyView;
    try {
      view = await this.dependencies.chronology.view(workspaceRoot);
    } catch (error) {
      if (error instanceof ChronologyParseError) {
        return { ok: false, message: error.message };
      }
      throw error;
    }

    return { ok: true, board: boardOf(view, await this.loadCardPaths(workspaceRoot)) };
  }

  private async loadCardPaths(workspaceRoot: StoryUri): Promise<ReadonlyMap<string, string>> {
    const scenes: SceneRoster = await this.dependencies.scenes.loadRoster(workspaceRoot);
    const cards: CardRoster = await this.dependencies.cards.loadRoster(workspaceRoot, ['character', 'background']);
    return new Map([
      ...scenes.entries.map((entry): [string, string] => [entry.content.header.id, bundleFileRelativePath(entry.path, 'card')]),
      ...cards.bundles.map((bundle): [string, string] => [bundle.header.id, bundleFileRelativePath(bundle.path, 'card')]),
    ]);
  }
}
