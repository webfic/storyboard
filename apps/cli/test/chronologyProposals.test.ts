import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';
import { MockAiProvider } from '../../../packages/story-ai/src/providers/MockAiProvider';

import type { ChoiceRequest, IPrompter, TextRequest } from '@/adapters/prompter';
import { CommandDispatcher, type DispatchDependencies } from '@/commands/commandDispatcher';
import { findCommand } from '@/commands/index';
import type { CommandOutcome } from '@/commands/outcome';
import { createCliContainer } from '@/container';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

const chronologyFile: string = '.storyboard/chronology.yaml';
const proposalFile: string = '.storyboard/cache/chronology-proposals.json';

interface Outcome {
  readonly exitCode: number;
  readonly text: string;
  readonly data: Record<string, unknown>;
}

interface QuestionStep {
  readonly step: 'question' | 'done';
  readonly remaining: number;
  readonly written: readonly string[];
  readonly question?: { readonly id: string; readonly kind: string; readonly proposal: string };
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

async function step(...args: string[]): Promise<QuestionStep> {
  const outcome: Outcome = await cli('chronology', 'interview', '--step', ...args);
  expect(outcome.exitCode, outcome.text).toBe(0);
  return outcome.data as unknown as QuestionStep;
}

function scriptedPrompter(picks: string[], texts: string[], announced: string[]): IPrompter {
  return {
    shouldConfirmPaidRuns: false,
    announce: (line: string): void => void announced.push(line),
    askText: async (_request: TextRequest): Promise<string | undefined> => texts.shift(),
    choose: async <T>(request: ChoiceRequest<T>): Promise<T | undefined> => {
      const wanted: string | undefined = picks.shift();
      return request.options.find((option) => option.label === wanted)?.value;
    },
  };
}

async function interviewInTerminal(prompter: IPrompter): Promise<CommandOutcome> {
  const container = createCliContainer({ workspacePath: workspace, logger: silentLogger, canPrompt: true, version: '0.0.0', prompter });
  return await findCommand('chronology interview')!.execute({
    container,
    args: { path: ['chronology', 'interview'], flags: {}, positionals: [] },
  });
}

function read(path: string): string {
  return readFileSync(join(workspace, path), 'utf8');
}

function readOnlyTraceRun(): Record<string, unknown> {
  const traces: string = join(workspace, '.storyboard/cache/traces');
  const runIds: readonly string[] = readdirSync(traces);
  expect(runIds).toHaveLength(1);
  return JSON.parse(readFileSync(join(traces, runIds[0] ?? '', 'run.json'), 'utf8')) as Record<string, unknown>;
}

async function writeScene(stem: string, beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'characters:', '  - hana', 'beats:', `  - ${beat}`, ''].join('\n'),
  );
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-chronology-proposals-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-chronology-proposals-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect((await cli('init', '--title', '제안 시험', '--genre', '미스터리')).exitCode).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await writeScene('001-harbor', '하나가 항구에 선다');
  await writeScene('002-market', '다음 날 하나가 시장에 간다');
  await writeScene('003-lighthouse', '하나가 등대에 오른다');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('chronology propose (#339)', () => {
  it('leaves proposals without touching the chronology, and never proposes what the author placed', async () => {
    await cli('chronology', 'place', '001', '1');
    const before: string = read(chronologyFile);

    const proposed: Outcome = await cli('chronology', 'propose');

    expect(proposed.exitCode, proposed.text).toBe(0);
    expect((proposed.data.proposals as { id: string }[]).map(({ id }) => id)).toEqual([
      'day-one',
      'scene-002-market',
      'scene-003-lighthouse',
      'mock-errand',
    ]);
    expect(read(chronologyFile)).toBe(before);
    expect(proposed.text).toContain('storyboard chronology interview');

    const shown: Outcome = await cli('chronology', 'show');
    expect(shown.text).toContain('받지 않은 연대기 제안 4개');
    expect((shown.data.proposals as unknown[]).length).toBe(4);
    expect(JSON.stringify((await cli('doctor')).data)).toContain('연대기 제안이 4개');
  });

  it('calls no model and writes nothing on a dry run, and says what it would read (#364)', async () => {
    await cli('chronology', 'place', '001', '1');
    const generate = vi.spyOn(MockAiProvider.prototype, 'generate');

    const proposed: Outcome = await cli('chronology', 'propose', '--dry-run');

    expect(proposed.exitCode, proposed.text).toBe(0);
    expect(generate).not.toHaveBeenCalled();
    expect(proposed.data).toEqual({
      isDryRun: true,
      written: false,
      modelCalls: 1,
      reads: { scenes: 3, unplacedScenes: 2, characters: 1, places: 0, events: 0 },
      pending: 0,
    });
    expect(proposed.text).toContain('--dry-run: 모델을 부르지 않았습니다.');
    expect(proposed.text).toContain('읽을 것: 씬 3개(날에 놓이지 않은 씬 2개), 인물 카드 1개, 배경 카드 0개, 연대기의 사건 0개');
    expect(existsSync(join(workspace, proposalFile))).toBe(false);
  });

  it('closes the trace of its call when the command ends (#402)', async () => {
    writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock', 'trace.enabled': true }));

    await cli('chronology', 'propose');

    expect(readOnlyTraceRun()).toMatchObject({ kind: 'ambient', status: 'completed', endedAt: expect.any(String) });
  });

  it('closes the trace as failed, with the reason, when the command fails (#402)', async () => {
    writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock', 'trace.enabled': true }));
    vi.spyOn(MockAiProvider.prototype, 'generate').mockRejectedValue(new Error('연결이 끊겼습니다'));

    await expect(cli('chronology', 'propose')).rejects.toThrow('연결이 끊겼습니다');

    expect(readOnlyTraceRun()).toMatchObject({
      kind: 'ambient',
      status: 'failed',
      failureMessage: expect.stringContaining('연결이 끊겼습니다'),
      endedAt: expect.any(String),
    });
  });

  it('says on a dry run that the proposals left earlier will be replaced', async () => {
    await cli('chronology', 'propose');

    const proposed: Outcome = await cli('chronology', 'propose', '--dry-run');

    expect(proposed.data).toMatchObject({ pending: 5 });
    expect(proposed.text).toContain('앞서 남긴 제안 5개는 새 제안으로 바뀝니다.');
  });
});

describe('chronology interview --step (#339)', () => {
  it('asks one proposal at a time, takes as the agent, and does not ask a skipped one again in the same pass', async () => {
    await cli('chronology', 'place', '001', '1');
    await cli('chronology', 'propose');

    const first: QuestionStep = await step();
    expect(first).toMatchObject({ step: 'question', remaining: 4, question: { id: 'day-one', kind: 'day-one' } });

    const second: QuestionStep = await step('--question', 'day-one', '--answer', '1');
    expect(second.written).toEqual(['연대기에 받았습니다: 1일째: 모의 첫날']);
    expect(second.question?.id).toBe('scene-002-market');

    const third: QuestionStep = await step('--question', 'scene-002-market', '--skip');
    expect(third.question?.id).toBe('scene-003-lighthouse');

    const fourth: QuestionStep = await step('--question', 'scene-003-lighthouse', '--write', '5일째');
    expect(fourth.written).toEqual(['연대기에 받았습니다: 씬 003-lighthouse → 5일째']);
    expect(fourth.question?.id).toBe('mock-errand');

    const done: QuestionStep = await step('--question', 'mock-errand', '--answer', '2');
    expect(done).toMatchObject({ step: 'done', remaining: 1 });

    const file: string = read(chronologyFile);
    expect(file).toContain('dayOne: 모의 첫날');
    expect(file).toMatch(/day: 5\n\s+from: agent/);
    expect(file).not.toContain('모의 볼일');
  });

  it('does not propose a dropped event again', async () => {
    await cli('chronology', 'propose');
    await cli('chronology', 'drop', 'mock-errand');

    const again: Outcome = await cli('chronology', 'propose');

    expect((again.data.proposals as { id: string }[]).map(({ id }) => id)).not.toContain('mock-errand');
    expect(again.text).toContain('앞서 버림');
  });

  it('lets the author take, change, drop and skip in a terminal', async () => {
    await cli('chronology', 'propose');
    const announced: string[] = [];

    const outcome: CommandOutcome = await interviewInTerminal(
      scriptedPrompter(['받는다', '고쳐서 받는다', '버린다', '건너뛴다'], ['4일째'], announced),
    );

    expect(outcome.ok).toBe(true);
    expect(announced).toEqual([
      '연대기에 받았습니다: 1일째: 모의 첫날',
      '연대기에 받았습니다: 씬 001-harbor → 4일째',
      '버렸습니다 (다시 제안하지 않습니다): 씬 002-market → 2일째',
    ]);
    expect(outcome.message).toBe('답하지 않은 제안 2개가 남았습니다.');
  });

  it('sends an agent without --step back to the author', async () => {
    const outcome: Outcome = await cli('chronology', 'interview');

    expect(outcome.exitCode).toBe(1);
    expect(outcome.text).toContain('--step --json');
  });
});

describe('chronology take (#339)', () => {
  it('names the drafts that went stale and how to reseal them', async () => {
    expect((await cli('draft', 'generate', '002-market', '--no-revise')).exitCode).toBe(0);
    await cli('chronology', 'place', '001', '1');
    await cli('chronology', 'propose');

    const taken: Outcome = await cli('chronology', 'take', 'scene-002-market');

    expect(taken.exitCode, taken.text).toBe(0);
    expect(taken.text).toContain('초고가 «낡음»이 된 씬: 002-market');
    expect(taken.text).toContain('storyboard state reseal 2 로');
    expect(taken.text).toContain('봉인하면 초고의 «낡음»도 지워지고');
    const listed: Outcome = await cli('scene', 'list');
    expect((listed.data.scenes as { stem: string; draft: string }[]).find(({ stem }) => stem === '002-market')?.draft).toBe('stale');
  });

  it('refuses a proposal the author has since settled', async () => {
    await cli('chronology', 'propose');
    await cli('chronology', 'place', '002', '9');

    const taken: Outcome = await cli('chronology', 'take', 'scene-002-market');

    expect(taken.exitCode).toBe(1);
    expect(taken.text).toContain('이미 연대기에 놓인 씬입니다');
    expect(read(chronologyFile)).toMatch(/day: 9\n\s+from: author/);
  });
});
