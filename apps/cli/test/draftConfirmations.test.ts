import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';
import { CommandDispatcher, type DispatchDependencies } from '@/commands/commandDispatcher';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

interface Outcome {
  readonly exitCode: number;
  readonly text: string;
  readonly data: Record<string, unknown>;
}

interface InterviewStep {
  readonly step: 'question' | 'done';
  readonly remaining: number;
  readonly written: readonly string[];
  readonly question?: { readonly id: string; readonly kind: string; readonly items?: readonly { readonly line: string }[] };
}

let home: string;
let workspace: string;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function cli(...args: string[]): Promise<Outcome> {
  const result = await new CommandDispatcher(deps()).dispatch([...args, '--json']);
  const parsed = JSON.parse(result.stdout || result.stderr) as { message?: string; data?: Record<string, unknown> };
  return { exitCode: result.exitCode, text: parsed.message ?? '', data: parsed.data ?? {} };
}

async function step(...args: string[]): Promise<InterviewStep> {
  const outcome: Outcome = await cli('state', 'interview', '001-harbor', '--step', ...args);
  expect(outcome.exitCode, outcome.text).toBe(0);
  return outcome.data as unknown as InterviewStep;
}

function read(path: string): string {
  return readFileSync(join(workspace, path), 'utf8');
}

function stateOf(stem: string): string {
  const path: string = join('scene', `${stem}.card`, 'state.yaml');
  return existsSync(join(workspace, path)) ? read(path) : '';
}

function confirmationFiles(): string[] {
  const root: string = join(workspace, '.storyboard', 'cache', 'scenes');
  return existsSync(root)
    ? readdirSync(root).filter((id) => existsSync(join(root, id, 'confirmation.json'))).map((id) => join(root, id, 'confirmation.json'))
    : [];
}

async function writeScene(stem: string, beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'characters:', '  - hana', 'beats:', `  - ${beat}`, ''].join('\n'),
  );
}

async function draft(stem: string, ...flags: string[]): Promise<Outcome> {
  return await cli('draft', 'generate', stem, '--no-revise', ...flags);
}

function tracedPrompts(runId: string): { readonly taskName: string; readonly prompt: string }[] {
  const run: string = join(workspace, ...STORYBOARD_RELATIVE_PATHS.traceDirectory.split('/'), runId);
  return readdirSync(join(run, 'calls')).map((file) => {
    const call = JSON.parse(readFileSync(join(run, 'calls', file), 'utf8')) as {
      taskName: string;
      messages: { hash: string }[];
    };
    return {
      taskName: call.taskName,
      prompt: call.messages.map(({ hash }) => readFileSync(join(run, 'blobs', `${hash}.txt`), 'utf8')).join('\n'),
    };
  });
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-confirm-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-confirm-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect((await cli('init', '--title', '확인 시험', '--genre', '미스터리')).exitCode).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await writeScene('001-harbor', '하나가 항구에 선다');
  await writeScene('002-market', '다음 날 하나가 시장에 간다');
  await writeScene('003-lighthouse', '하나가 등대에 오른다');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('confirming drafts (#339 step 10)', () => {
  it('changes nothing in a work without a chronology', async () => {
    expect((await draft('001-harbor')).exitCode).toBe(0);
    const second: Outcome = await draft('002-market');

    expect(second.exitCode, second.text).toBe(0);
    expect(stateOf('001-harbor')).not.toContain('open:');
    expect(confirmationFiles()).toEqual([]);
  });

  it('asks only what the draft decided, and holds the next scene until the author answers', async () => {
    await cli('chronology', 'place', '001', '1');

    const first: Outcome = await draft('001-harbor');
    expect(first.exitCode, first.text).toBe(0);
    expect(first.text).toContain('storyboard state interview 001-harbor');
    expect(stateOf('001-harbor')).toContain('open: 3');
    expect(stateOf('001-harbor')).toContain('모의 사실: 비트에 적힌 일이 일어났다');
    expect(stateOf('001-harbor')).not.toContain('모의 사실: 초고가 정한 신상');

    const held: Outcome = await draft('002-market');
    expect(held.exitCode).not.toBe(0);
    expect(held.text).toContain('앞 씬에 답하지 않은 확인');
    expect(held.text).toContain('001-harbor 3개');
    expect(existsSync(join(workspace, 'draft', '002-market.md'))).toBe(false);

    const doctor: Outcome = await cli('doctor');
    expect(doctor.text + JSON.stringify(doctor.data)).toContain('답하지 않은 확인: 001-harbor 3개');
  });

  it('takes, drops and bundles motifs one question at a time, then reviews what passed', async () => {
    await cli('chronology', 'place', '001', '1');
    await draft('001-harbor');

    const opened: InterviewStep = await step();
    expect(opened.question?.id).toBe('c2');

    const afterTake: InterviewStep = await step('--question', 'c2', '--answer', '1');
    expect(afterTake.written.join('\n')).toContain('받았습니다: 모의 사실: 초고가 정한 신상');
    expect(afterTake.question?.id).toBe('c3');

    const afterDrop: InterviewStep = await step('--question', 'c3', '--answer', '3');
    expect(afterDrop.written.join('\n')).toContain('초고에는 그대로 남아 있습니다 (비트 2 근처)');
    expect(afterDrop.question?.kind).toBe('motifs');
    expect(afterDrop.question?.items?.length).toBe(2);

    const afterMotifs: InterviewStep = await step('--question', 'motifs', '--answer', '1');
    expect(afterMotifs.question?.id).toBe('passed');
    expect(afterMotifs.remaining).toBe(0);

    const unanswered: Outcome = await cli('state', 'interview', '001-harbor', '--step', '--question', 'passed');
    expect(unanswered.exitCode).not.toBe(0);

    const done: InterviewStep = await step('--question', 'passed', '--answer', '0');
    expect(done.step).toBe('done');

    const state: string = stateOf('001-harbor');
    expect(state).not.toContain('open:');
    expect(state).toContain('모의 사실: 초고가 정한 신상');
    expect(state).toContain('모의 소품: 낡은 등불');
    expect(state).not.toContain('모의 소품: 젖은 장화');
    expect(state).not.toContain('모의 관계: 서로 존댓말을 쓴다');

    const next: Outcome = await draft('002-market');
    expect(next.exitCode, next.text).toBe(0);

    const doctor: Outcome = await cli('doctor');
    expect(doctor.text + JSON.stringify(doctor.data)).toContain('버렸지만 초고에 남아 있는 것: 001-harbor 2개');
  });

  it('keeps a secret in the chronology as the agent line, with the day the draft gave', async () => {
    await cli('chronology', 'place', '001', '1');
    await draft('001-harbor');

    const kept: InterviewStep = await step('--question', 'c2', '--answer', '2', '--reveal', 'none');

    expect(kept.written.join('\n')).toContain('연대기에 숨은 사건으로 적었습니다 (1일째 밤, 밝히는 씬 없이)');
    const chronology: string = read('.storyboard/chronology.yaml');
    expect(chronology).toContain('secret-001-harbor-c2');
    expect(chronology).toContain('from: agent');
    expect(stateOf('001-harbor')).toContain('open: 2');
    expect(stateOf('001-harbor')).not.toContain('모의 사실: 초고가 정한 신상');
  });

  it('lets --unconfirmed write the next scene once and names it when the item is dropped later', async () => {
    await cli('chronology', 'place', '001', '1');
    await draft('001-harbor');

    const params: string = join(workspace, 'trace.json');
    writeFileSync(params, JSON.stringify({ 'trace.enabled': true }));
    const passed: Outcome = await draft('002-market', '--unconfirmed', '--params', params);
    expect(passed.exitCode, passed.text).toBe(0);
    expect(existsSync(join(workspace, 'draft', '002-market.md'))).toBe(true);
    const marked: string[] = tracedPrompts(String(passed.data.traceRunId))
      .filter(({ prompt }) => prompt.includes('(확인 전) 모의 사실: 초고가 정한 신상'))
      .map(({ taskName }) => taskName);
    expect(marked.length).toBeGreaterThan(0);

    const dropped: InterviewStep = await step('--question', 'c3', '--answer', '3');
    expect(dropped.written.join('\n')).toContain('«확인 전»으로 받아 쓴 씬: 002-market');
  });

  it('stops a batch at the held scene', async () => {
    await cli('chronology', 'place', '001', '1');

    const batch: Outcome = await cli('draft', 'generate', '--all', '--no-revise');

    expect(batch.exitCode).not.toBe(0);
    expect(batch.text).toContain('멈췄습니다: 생성 1건, 남은 씬 2개.');
    expect(batch.text).toContain('storyboard state interview 001-harbor');
    expect(existsSync(join(workspace, 'draft', '002-market.md'))).toBe(false);
  });

  it('tells another machine to re-extract when the questions are not in its cache', async () => {
    await cli('chronology', 'place', '001', '1');
    await draft('001-harbor');
    for (const file of confirmationFiles()) {
      rmSync(file);
    }

    const lost: Outcome = await cli('state', 'interview', '001-harbor', '--step');
    expect(lost.exitCode).not.toBe(0);
    expect(lost.text).toContain('storyboard state generate 1 --force');

    const doctor: Outcome = await cli('doctor');
    expect(doctor.text + JSON.stringify(doctor.data)).toContain('질문이 이 기기에 없는 씬: 001-harbor');

    expect((await cli('state', 'generate', '1', '--force')).exitCode).toBe(0);
    expect((await step()).question?.id).toBe('c2');
  });
});
