import type { CliContainer } from '@/container';
import type { ChronologyProposalDecision, DescribedChronologyProposal } from '@storyboard/story-app';
import type { SceneListItem } from '@storyboard/story-contracts';

export interface ProposalView {
  readonly id: string;
  readonly kind: DescribedChronologyProposal['proposal']['kind'];
  readonly line: string;
  readonly source: string;
  readonly why: string;
}

export type StaleScenes = ReadonlyMap<string, number>;

export const proposalCommandLines: readonly string[] = [
  '하나씩 정하려면: storyboard chronology interview (에이전트는 --step --json 으로 하나씩 받아 작가에게 묻습니다)',
  '받기: storyboard chronology take <id>… | --all   버리기: storyboard chronology drop <id>… | --all',
];

export function viewProposal({ proposal, line }: DescribedChronologyProposal): ProposalView {
  return { id: proposal.id, kind: proposal.kind, line, source: proposal.source, why: proposal.why };
}

export function basisOf({ proposal }: DescribedChronologyProposal): string {
  return [proposal.source, proposal.why].filter((part) => part.length > 0).join(' · ');
}

export function renderProposalRow(described: DescribedChronologyProposal): string {
  const basis: string = basisOf(described);
  return [`  ${described.proposal.id}  ${described.line}`, ...(basis.length === 0 ? [] : [`      근거: ${basis}`])].join('\n');
}

export async function readStaleScenes(container: CliContainer): Promise<StaleScenes> {
  const scenes: readonly SceneListItem[] = await container.drafts.listScenes(container.workspaceRoot);
  return new Map(scenes.filter(({ status }) => status === 'stale').map(({ stem, order }): [string, number] => [stem, order]));
}

export function describeNewlyStale(before: StaleScenes, after: StaleScenes): string[] {
  const fresh: readonly [string, number][] = [...after].filter(([stem]) => !before.has(stem));
  return fresh.length === 0
    ? []
    : [
        `연대기에서 받는 내용이 바뀌어 초고가 «낡음»이 된 씬: ${fresh.map(([stem]) => stem).join(', ')}`,
        `  지금 초고가 맞으면 storyboard state reseal ${fresh.map(([, order]) => order).join(',')} 로 이야기 상태를 다시 봉인하세요. 봉인하지 않으면 이 씬이 남긴 사실이 다음 씬의 프롬프트에서 빠집니다.`,
        '  봉인해도 초고의 «낡음» 표시는 남고, draft generate --all 은 이 씬의 초고를 다시 만듭니다.',
      ];
}

export function describeDecision(decision: Extract<ChronologyProposalDecision, { ok: true }>): string[] {
  const isEmpty: boolean = decision.taken.length === 0 && decision.dropped.length === 0 && decision.failures.length === 0;
  return [
    ...(isEmpty ? ['받거나 버릴 제안이 없습니다. 제안을 받으려면: storyboard chronology propose'] : []),
    ...decision.taken.map(({ line }) => `✓ 연대기에 받았습니다: ${line}`),
    ...decision.dropped.map(({ line }) => `✓ 버렸습니다 (다시 제안하지 않습니다): ${line}`),
    ...decision.failures.map((failure) => `받지 못했습니다: ${failure}`),
    ...(decision.remaining === 0 ? [] : [`남은 제안 ${decision.remaining}개 (storyboard chronology interview)`]),
  ];
}

export function decisionData(decision: Extract<ChronologyProposalDecision, { ok: true }>): object {
  return {
    taken: decision.taken.map(viewProposal),
    dropped: decision.dropped.map(viewProposal),
    failures: decision.failures,
    remaining: decision.remaining,
  };
}
