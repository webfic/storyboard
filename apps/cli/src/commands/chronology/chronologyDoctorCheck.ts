import type { DoctorCheck } from '@/commands/doctorCheck';
import { describeChronologyFinding } from '@/commands/chronology/chronologyViews';
import type { CliContainer } from '@/container';
import type { ChronologyView } from '@storyboard/story-app';
import { ChronologyParseError, isChronologyConflict, type ChronologyFinding } from '@storyboard/story-format';

const label: string = '연대기';
const fix: string = 'storyboard chronology show';

async function readView(container: Pick<CliContainer, 'chronology' | 'workspaceRoot'>): Promise<ChronologyView | DoctorCheck> {
  try {
    return await container.chronology.view(container.workspaceRoot);
  } catch (error) {
    if (error instanceof ChronologyParseError) {
      return { status: 'fail', label, detail: error.message, fix: 'git diff .storyboard/chronology.yaml' };
    }
    throw error;
  }
}

function describeAll(findings: readonly ChronologyFinding[], view: ChronologyView): string {
  return findings.map((finding) => describeChronologyFinding(finding, view.names)).join(' / ');
}

async function checkProposals(container: Pick<CliContainer, 'chronologyProposals' | 'workspaceRoot'>): Promise<DoctorCheck[]> {
  const pending: number = (await container.chronologyProposals.pending(container.workspaceRoot)).length;
  return pending === 0
    ? []
    : [
        {
          status: 'info',
          label,
          detail: `받지도 버리지도 않은 연대기 제안이 ${pending}개 있습니다. 작품 캐시에만 있어 다른 기기로 넘어가지 않습니다.`,
          fix: 'storyboard chronology interview',
        },
      ];
}

export async function checkChronology(
  container: Pick<CliContainer, 'chronology' | 'chronologyProposals' | 'workspaceRoot'>,
): Promise<DoctorCheck[]> {
  const view: ChronologyView | DoctorCheck = await readView(container);
  if ('status' in view) {
    return [view];
  }
  if (!view.exists) {
    return await checkProposals(container);
  }

  const conflicts: readonly ChronologyFinding[] = view.findings.filter(isChronologyConflict);
  const looks: readonly ChronologyFinding[] = view.findings.filter((finding) => !isChronologyConflict(finding));
  const sceneCount: number = view.table.rows.filter(({ kind }) => kind === 'scene').length + view.table.unplaced.length;
  const placedCount: number = sceneCount - view.table.unplaced.length;
  const summary: DoctorCheck =
    conflicts.length === 0
      ? {
          status: 'ok',
          label,
          detail: `씬 ${sceneCount}개 가운데 ${placedCount}개를 날에 놓았고, 씬 밖의 사건이 ${view.chronology.events.length}개 있습니다.`,
        }
      : { status: 'warn', label, detail: describeAll(conflicts, view), fix };

  return [
    summary,
    ...(looks.length === 0 ? [] : [{ status: 'info', label, detail: `살펴볼 것: ${describeAll(looks, view)}`, fix } satisfies DoctorCheck]),
    ...(await checkProposals(container)),
  ];
}
