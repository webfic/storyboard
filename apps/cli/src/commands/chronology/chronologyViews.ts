import { describeChronologyFinding, type ChronologyView } from '@storyboard/story-app';
import {
  describeChronologyDay,
  describeChronologyRowTime,
  describeChronologyWhen,
  isChronologyConflict,
  type ChronologyFinding,
  type ChronologyRow,
  type StoryChronology,
} from '@storyboard/story-format';

function nameOf(names: ReadonlyMap<string, string>, id: string): string {
  return names.get(id) ?? id;
}

function describeRow(row: ChronologyRow, view: ChronologyView): string {
  const { names } = view;
  const head: string =
    row.kind === 'scene' ? `씬 ${nameOf(names, row.id)} «${row.what}»` : `사건 ${row.id}: ${row.what}`;
  const details: readonly string[] = [
    describeChronologyRowTime(row, view.table.rows),
    row.who.map((id) => nameOf(names, id)).join(', '),
    row.place === undefined ? '' : nameOf(names, row.place),
    row.aside === 'past' ? '회상' : '',
    row.reveal === undefined ? '' : `씬 ${nameOf(names, row.reveal)}에서 밝혀짐`,
    row.from === 'agent' ? '에이전트' : '',
  ].filter((detail) => detail.length > 0);
  return details.length === 0 ? `  ${head}` : `  ${head} — ${details.join(' · ')}`;
}

function describeHeader(chronology: StoryChronology): string {
  const frame: readonly string[] = [
    chronology.dayOne === undefined ? '' : `1일째: ${chronology.dayOne}`,
    chronology.date === undefined ? '' : `날짜 ${chronology.date}부터`,
  ].filter((part) => part.length > 0);
  return frame.length === 0 ? '연대기' : `연대기 (${frame.join(', ')})`;
}

export function renderChronology(view: ChronologyView, rows: readonly ChronologyRow[]): string {
  const { chronology } = view;
  const lines: string[] = [describeHeader(chronology)];
  let previousDay: string | undefined;

  for (const row of rows) {
    const day: string = describeChronologyDay(row.when, chronology.date);
    if (day !== previousDay) {
      lines.push(day);
      previousDay = day;
    }
    lines.push(describeRow(row, view));
  }

  return lines.join('\n');
}

export function renderChronologyFindings(view: ChronologyView): readonly string[] {
  const conflicts: readonly ChronologyFinding[] = view.findings.filter(isChronologyConflict);
  const looks: readonly ChronologyFinding[] = view.findings.filter((finding) => !isChronologyConflict(finding));
  return [
    ...conflicts.map((finding) => `! ${describeChronologyFinding(finding, view.names)}`),
    ...looks.map((finding) => `? ${describeChronologyFinding(finding, view.names)}`),
  ];
}

export function chronologyData(view: ChronologyView, rows: readonly ChronologyRow[]): object {
  return {
    exists: view.exists,
    chronology: view.chronology,
    rows: rows.map((row) => ({
      ...row,
      day: describeChronologyDay(row.when, view.chronology.date),
      when: describeChronologyWhen(row.when, view.chronology.date),
      label: view.names.get(row.id) ?? row.id,
    })),
    unplaced: view.table.unplaced.map(({ stem }) => stem),
    findings: view.findings.map((finding) => ({
      ...finding,
      isConflict: isChronologyConflict(finding),
      message: describeChronologyFinding(finding, view.names),
    })),
  };
}
