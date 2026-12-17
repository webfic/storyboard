import type { ChronologyView } from '@storyboard/story-app';
import {
  describeChronologyDay,
  describeChronologyPoint,
  describeChronologyWhen,
  isChronologyConflict,
  type ChronologyFinding,
  type ChronologyRow,
  type ChronologySpot,
  type StoryChronology,
} from '@storyboard/story-format';

function nameOf(names: ReadonlyMap<string, string>, id: string): string {
  return names.get(id) ?? id;
}

function describeSpot(spot: ChronologySpot, names: ReadonlyMap<string, string>): string {
  if (spot.event !== undefined) {
    return `사건 ${spot.event}`;
  }

  const scene: string = spot.scene === undefined ? '' : `씬 ${nameOf(names, spot.scene)}`;
  return spot.beat === undefined ? scene : `${scene} 비트 ${spot.beat}`;
}

export function describeChronologyFinding(finding: ChronologyFinding, names: ReadonlyMap<string, string>): string {
  switch (finding.kind) {
    case 'unknown-scene':
      return `없는 씬을 가리킵니다: ${finding.scene} (${describeSpot(finding.at, names)})`;
    case 'unknown-character':
      return `인물 카드가 없습니다: ${finding.who} (${describeSpot(finding.at, names)})`;
    case 'unknown-place':
      return `배경 카드가 없습니다: ${finding.place} (${describeSpot(finding.at, names)})`;
    case 'two-places':
    case 'two-places-in-part': {
      const [left, right] = finding.at;
      const sameness: string = finding.kind === 'two-places' ? '같은 시각' : '같은 때';
      return (
        `${nameOf(names, finding.who)}이(가) ${finding.day}일째 ${sameness}에 두 곳에 있습니다: ` +
        `${nameOf(names, finding.places[0])}(${describeSpot(left, names)}) · ${nameOf(names, finding.places[1])}(${describeSpot(right, names)})`
      );
    }
    case 'earlier-scene':
      return `씬 ${nameOf(names, finding.scene)}이(가) 앞 씬 ${nameOf(names, finding.previous)}보다 이른 때입니다. 회상이면 --past 로 놓아 주세요.`;
    case 'learner-absent':
      return `${nameOf(names, finding.who)}이(가) 알게 되는 씬 ${nameOf(names, finding.scene)}에 나오지 않습니다 (${describeSpot(finding.at, names)})`;
  }
}

function describeRow(row: ChronologyRow, names: ReadonlyMap<string, string>): string {
  const head: string =
    row.kind === 'scene' ? `씬 ${nameOf(names, row.id)} «${row.what}»` : `사건 ${row.id}: ${row.what}`;
  const details: readonly string[] = [
    describeChronologyPoint(row.when),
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
  const { chronology, names } = view;
  const lines: string[] = [describeHeader(chronology)];
  let previousDay: string | undefined;

  for (const row of rows) {
    const day: string = describeChronologyDay(row.when, chronology.date);
    if (day !== previousDay) {
      lines.push(day);
      previousDay = day;
    }
    lines.push(describeRow(row, names));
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
