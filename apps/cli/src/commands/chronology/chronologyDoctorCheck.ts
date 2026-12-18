import type { DoctorCheck } from '@/commands/doctorCheck';
import { describeChronologyFinding } from '@/commands/chronology/chronologyViews';
import type { CliContainer } from '@/container';
import type { ChronologyView, ConfirmationOverview, OpenConfirmation } from '@storyboard/story-app';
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

const confirmLabel: string = '초고 확인';

async function checkConfirmations(container: Pick<CliContainer, 'drafts' | 'workspaceRoot'>): Promise<DoctorCheck[]> {
  const overview: ConfirmationOverview | undefined = await container.drafts.confirmations.overview(container.workspaceRoot);
  if (overview === undefined) {
    return [];
  }
  const waiting: readonly OpenConfirmation[] = overview.open.filter((scene) => !overview.lost.some((lost) => lost.stem === scene.stem));
  const checks: DoctorCheck[] = [];
  if (waiting.length > 0) {
    checks.push({
      status: 'info',
      label: confirmLabel,
      detail: `답하지 않은 확인: ${waiting.map((scene) => `${scene.stem} ${scene.open}개`).join(', ')}. 답하기 전에는 그 뒤 씬을 쓰지 않습니다.`,
      fix: `storyboard state interview ${waiting[0]?.stem ?? ''}`,
    });
  }
  if (overview.lost.length > 0) {
    checks.push({
      status: 'warn',
      label: confirmLabel,
      detail: `확인이 남았지만 질문이 이 기기에 없는 씬: ${overview.lost.map((scene) => scene.stem).join(', ')}. 질문은 작품 캐시에만 있어 다른 기기로 넘어가지 않습니다.`,
      fix: `storyboard state generate ${overview.lost.map((scene) => scene.order).join(',')} --force`,
    });
  }
  if (overview.dropped.length > 0) {
    checks.push({
      status: 'info',
      label: confirmLabel,
      detail: `버렸지만 초고에 남아 있는 것: ${overview.dropped.map((scene) => `${scene.stem} ${scene.count}개`).join(', ')}. 다음 씬에는 전하지 않습니다.`,
      fix: 'storyboard draft edit <씬> --instruction "<무엇을 뺄지>"',
    });
  }
  return checks;
}

export async function checkChronology(
  container: Pick<CliContainer, 'chronology' | 'chronologyProposals' | 'drafts' | 'workspaceRoot'>,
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
    ...(await checkConfirmations(container)),
  ];
}
