import { type ChronologyFinding, type ChronologySpot } from '@storyboard/story-chronology';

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
