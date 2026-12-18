import type * as vscode from 'vscode';
import { test } from 'vitest';

import type {
  StudioChatRequest,
  StudioEntityContext,
  StudioSceneFocus,
} from '@storyboard/story-app';
import type { StudioChatTurn, StudioEntity } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import { StudioInvokeResolver } from '../../../packages/story-rpc-host/src/studioToolResolver';
import type { StudioToolDiagnostics } from '@/presentation/providers/studioToolDiagnostics';

import { createUsageSummary, type UsageSummary } from './usageSummary';
import {
  createHarnessApplication,
  type HarnessApplication,
  harnessLogger,
} from './harnessApplication';

const workspace: string = process.env.STUDIO_WS ?? process.env.SCENE_WS ?? '';
const provider: string | undefined = process.env.STUDIO_PROVIDER ?? process.env.SCENE_PROVIDER;
const model: string | undefined = process.env.STUDIO_MODEL ?? process.env.SCENE_MODEL;
const onlyScenario: string | undefined = process.env.STUDIO_CASE;
const shouldApplyProposals: boolean = process.env.STUDIO_APPLY !== '0';

interface Scenario {
  readonly name: string;
  readonly entity: StudioEntity;
  readonly sceneFocus: StudioSceneFocus;
  readonly instruction: string;
  readonly history?: readonly StudioChatTurn[];
  readonly expectation: string;
}

const scenarios: readonly Scenario[] = [
  {
    name: 'vague-card',
    entity: { kind: 'character', key: 'seoha' },
    sceneFocus: 'draft',
    instruction: '서하를 좀 더 입체적으로 만들어줘',
    expectation: '모호한 지시 → ask 로 되물어야 한다',
  },
  {
    name: 'clear-card',
    entity: { kind: 'character', key: 'seoha' },
    sceneFocus: 'draft',
    instruction:
      '서하가 어릴 때 물에 빠진 적이 있어서 비 오는 날이면 손이 떨린다는 특성을 traits 에 더해줘',
    expectation: '명확한 지시 → propose(card) + 정합성 판정',
  },
  {
    name: 'ripple-background',
    entity: { kind: 'background', key: 'sugildang' },
    sceneFocus: 'draft',
    instruction:
      '기억을 담는 유리병 색을 푸른색에서 호박색으로 바꿔줘. 세공소의 모든 병이 호박빛이야.',
    expectation: 'propose(card) + followUps 로 영향받는 인물·씬을 지목해야 한다',
  },
  {
    name: 'arc',
    entity: { kind: 'character', key: 'seoha' },
    sceneFocus: 'draft',
    instruction:
      '서하가 이야기를 거치며 어떻게 변하는지 인물 카드에 단계별로 정리해줘. 상태 필드는 건드리지 말고.',
    expectation: 'propose(card) — arc 필드에 객체 배열로 써야 한다',
  },
  {
    name: 'scene-card',
    entity: { kind: 'scene', key: '01-selling-the-first-memory' },
    sceneFocus: 'card',
    instruction: '이 씬의 갈등을 더 선명하게 정리해줘',
    expectation: 'propose(card) — 서술 필드만 건드려야 한다',
  },
  {
    name: 'scene-card-blocked',
    entity: { kind: 'scene', key: '01-selling-the-first-memory' },
    sceneFocus: 'card',
    instruction: '이 씬 등장인물에 junhee 를 추가해줘',
    expectation: '구조 필드는 막혀 있으므로 say 로 거절 안내해야 한다',
  },
  {
    name: 'draft-continuity-tool',
    entity: { kind: 'scene', key: '01-selling-the-first-memory' },
    sceneFocus: 'draft',
    instruction: '이 초안이 카드·설정과 어긋나는 부분이 있는지 검사해줘',
    expectation: 'invoke(continuityCheck) → say 로 결과를 보고해야 한다',
  },
  {
    name: 'draft-expand-tool',
    entity: { kind: 'scene', key: '01-selling-the-first-memory' },
    sceneFocus: 'draft',
    instruction: '도입부 첫 문단이 너무 건조해. 도구를 써서 더 길게 풀어 쓴 다음 다듬어서 제안해줘',
    expectation: 'invoke(expand) → 초벌을 다듬어 propose(draft) 해야 한다',
  },
  {
    name: 'draft-section',
    entity: { kind: 'scene', key: '01-selling-the-first-memory' },
    sceneFocus: 'draft',
    instruction: '도입부 첫 문단을 비 소리가 더 도드라지게 고쳐줘',
    expectation: 'propose(draft) — 본문 일부 구간만 교체해야 한다',
  },
];

const harnessDiagnostics = {
  publishContinuity: async (_uri: unknown, issues: readonly unknown[]): Promise<void> => {
    console.log(`  [diagnostics] continuity ${issues.length}건 게시`);
  },
  publishGrammar: async (_uri: unknown, issues: readonly unknown[]): Promise<void> => {
    console.log(`  [diagnostics] grammar ${issues.length}건 게시`);
  },
} as unknown as StudioToolDiagnostics;

function describeTurn(turn: StudioChatTurn): string {
  if (turn.role === 'user') {
    return `user: ${turn.text}`;
  }

  switch (turn.kind) {
    case 'say':
      return [`say: ${turn.message}`, describeFollowUps(turn.followUps)].filter(Boolean).join('\n');
    case 'ask':
      return `ask: ${turn.question}\n  options: ${turn.options.join(' | ') || '(없음)'}`;
    case 'result':
      return `result: ${turn.message}`;
    case 'proposal':
      return [
        `propose(${turn.patch.target}) → ${turn.targetFile}`,
        `  summary: ${turn.summary}`,
        turn.message ? `  message: ${turn.message}` : '',
        `  validation: ${turn.validation.state}${turn.validation.warnings
          .map(
            (warning) =>
              `\n    ⚠ ${warning.message}${warning.source ? ` (${warning.source})` : ''}`,
          )
          .join('')}`,
        describePatch(turn),
        describeFollowUps(turn.followUps),
      ]
        .filter(Boolean)
        .join('\n');
  }
}

function describePatch(turn: Extract<StudioChatTurn, { kind: 'proposal' }>): string {
  if (turn.patch.target === 'card') {
    return turn.patch.changes
      .map(
        (change) =>
          `  field ${change.field} = ${
            Array.isArray(change.value)
              ? `[${change.value.map(describeCardEntry).join(' / ')}]`
              : String(change.value)
          }`,
      )
      .join('\n');
  }

  return turn.patch.replacements
    .map(
      (replacement) =>
        `  [${replacement.startOffset}-${replacement.endOffset}] → ${replacement.newText.slice(0, 120)}${
          replacement.newText.length > 120 ? '…' : ''
        }`,
    )
    .join('\n');
}

function describeCardEntry(entry: string | Readonly<Record<string, string>>): string {
  return typeof entry === 'string'
    ? entry
    : Object.entries(entry)
        .map(([key, value]) => `${key}=${value}`)
        .join(', ');
}

function describeFollowUps(
  followUps:
    | readonly { kind: string; key: string; reason: string; targetFile: string }[]
    | undefined,
): string {
  if (!followUps || followUps.length === 0) {
    return '';
  }

  return [
    '  followUps:',
    ...followUps.map((followUp) => `    → ${followUp.targetFile}: ${followUp.reason}`),
  ].join('\n');
}

function createTurnId(scenario: Scenario): string {
  return `${scenario.name}-${Math.random().toString(36).slice(2, 8)}`;
}

async function runScenario(harness: HarnessApplication, scenario: Scenario): Promise<void> {
  const { application, workspaceRoot } = harness;
  const context: StudioEntityContext | undefined =
    await application.studio.context.readEntityContext(
      workspaceRoot,
      scenario.entity,
      scenario.sceneFocus,
    );

  if (!context) {
    console.log(`\n### ${scenario.name} — 대상을 찾을 수 없음`);
    return;
  }

  console.log(`\n${'='.repeat(78)}`);
  console.log(`### ${scenario.name} — ${context.targetFile}`);
  console.log(`기대: ${scenario.expectation}`);
  console.log(`지시: ${scenario.instruction}`);
  console.log('-'.repeat(78));

  const startedAt: number = Date.now();
  const turns: readonly StudioChatTurn[] = await application.studio.chat({
    workspaceRoot,
    entityContext: context,
    history: scenario.history ?? [],
    instruction: scenario.instruction,
    hasSelection: false,
    resolveLookup: (requests) => application.studio.context.resolveLookups(workspaceRoot, requests),
    ...resolveInvokeFor(harness, scenario, context),
    resolveFollowUps: (followUps) =>
      application.studio.context.resolveFollowUps(workspaceRoot, followUps),
    createTurnId: () => createTurnId(scenario),
    onStage: (stage) => console.log(`  [${stage}]`),
  });
  const elapsedSeconds: string = ((Date.now() - startedAt) / 1000).toFixed(1);

  for (const turn of turns) {
    console.log(describeTurn(turn));
    await applyProposal(harness, scenario.entity, turn);
  }

  const waitingReasons: readonly string[] = (
    await application.studio.followUps.list(workspaceRoot, scenario.entity)
  ).map((followUp) => followUp.reason);
  if (waitingReasons.length > 0) {
    console.log(`  넘어온 작업 ${waitingReasons.length}건: ${waitingReasons.join(' / ')}`);
  }

  console.log(`  (${elapsedSeconds}s)`);
}

function resolveInvokeFor(
  harness: HarnessApplication,
  scenario: Scenario,
  context: StudioEntityContext,
): Pick<StudioChatRequest, 'resolveInvoke'> {
  if (
    context.patchTarget !== 'draft' ||
    context.baseline === undefined ||
    context.targetUri === undefined
  ) {
    return {};
  }

  const { application, workspaceRoot } = harness;
  return {
    resolveInvoke: new StudioInvokeResolver(
      {
        logger: harnessLogger,
        diagnostics: harnessDiagnostics,
        documents: { drafts: application.drafts, project: application.project },
      },
      {
        workspaceRoot: asEditorUri(workspaceRoot),
        sceneStem: scenario.entity.key,
        draftUri: asEditorUri(context.targetUri),
        baseline: context.baseline,
      },
    ).resolve,
  };
}

function asEditorUri(uri: StoryUri): vscode.Uri {
  return uri as vscode.Uri;
}

async function applyProposal(
  harness: HarnessApplication,
  entity: StudioEntity,
  turn: StudioChatTurn,
): Promise<void> {
  if (!shouldApplyProposals || turn.role !== 'assistant' || turn.kind !== 'proposal') {
    return;
  }

  const applied: { readonly status: string; readonly message: string } =
    await harness.application.studio.applyProposal(harness.workspaceRoot, entity, turn);
  console.log(`  apply(${applied.status}): ${applied.message}`);
}

test('studio chat against a real workspace', async () => {
  if (!workspace) {
    throw new Error('STUDIO_WS 를 지정하세요.');
  }

  const usage: UsageSummary = createUsageSummary();
  const harness: HarnessApplication = createHarnessApplication({
    workspacePath: workspace,
    ...(provider === undefined ? {} : { provider }),
    ...(model === undefined ? {} : { model }),
    onUsage: usage.onUsage,
  });
  const selected: readonly Scenario[] = onlyScenario
    ? scenarios.filter((scenario) => scenario.name === onlyScenario)
    : scenarios;

  try {
    await harness.application.workspace.prepare(harness.workspaceRoot);
    for (const scenario of selected) {
      await runScenario(harness, scenario);
    }
  } finally {
    usage.print();
    await harness.application.dispose();
  }
});
