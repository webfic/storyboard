import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { StoryboardApplication, type StudioQuestionAnswerResult, type StudioQuestionListing } from '@storyboard/story-app';
import type { StudioQuestionView } from '@storyboard/story-contracts';
import { NodeUri } from '@storyboard/story-model';
import { NodeFileSystem, NodeSqlDatabaseHost, NodeWorkspaceLocator } from '@storyboard/story-host-node';
import { ConfigBridge, SecretStore } from '@storyboard/story-settings';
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
}

let home: string;
let workspace: string;
let application: StoryboardApplication;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function cli(...args: string[]): Promise<Outcome> {
  const result = await new CommandDispatcher(deps()).dispatch([...args, '--json']);
  const parsed = JSON.parse(result.stdout || result.stderr) as { message?: string };
  return { exitCode: result.exitCode, text: parsed.message ?? '' };
}

function createApplication(): StoryboardApplication {
  return new StoryboardApplication(
    {
      fileSystem: new NodeFileSystem(),
      workspaceLocator: new NodeWorkspaceLocator({ uri: NodeUri.file(workspace), name: 'ws' }),
      logger: silentLogger,
      secretStore: new SecretStore({
        get: async () => undefined,
        store: async () => undefined,
        delete: async () => undefined,
      }),
      configBridge: new ConfigBridge({
        getConfiguration: () => ({ get: <T>(_section: string, defaultValue: T): T => defaultValue }),
      }),
      sqlDatabaseHost: new NodeSqlDatabaseHost(),
    },
    { generator: 'storyboard@0.0.0-test' },
  );
}

function root(): NodeUri {
  return NodeUri.file(workspace);
}

async function sceneQuestions(stem: string): Promise<readonly StudioQuestionView[]> {
  const listed: StudioQuestionListing = await application.studioQuestions.list(root(), { kind: 'scene', stem });
  if (!listed.ok) {
    throw new Error(listed.message);
  }
  return listed.set.questions;
}

function stateOf(stem: string): string {
  const path: string = join(workspace, 'scene', `${stem}.card`, 'state.yaml');
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

async function writeScene(stem: string, beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'characters:', '  - hana', 'beats:', `  - ${beat}`, ''].join('\n'),
  );
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-questions-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-questions-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect((await cli('init', '--title', '질문 시험', '--genre', '미스터리')).exitCode).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await writeScene('001-harbor', '하나가 항구에 선다');
  await writeScene('002-market', '다음 날 하나가 시장에 간다');
  await cli('chronology', 'place', '001', '1');
  expect((await cli('draft', 'generate', '001-harbor', '--no-revise')).exitCode).toBe(0);
  application = createApplication();
});

afterEach(() => {
  application.dispose();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

function keysOf(questions: readonly StudioQuestionView[]): string[] {
  return questions.map(({ kind, id }) => `${kind}:${id}`);
}

async function answerScene(
  kind: StudioQuestionView['kind'],
  id: string,
  answer: Parameters<StoryboardApplication['studioQuestions']['answer']>[1]['answer'],
): Promise<StudioQuestionAnswerResult> {
  return await application.studioQuestions.answer(root(), { scope: { kind: 'scene', stem: '001-harbor' }, kind, id, answer });
}

function linesOf(result: StudioQuestionAnswerResult): string {
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.lines.join('\n');
}

describe('questions in the studio (#339 step 12)', () => {
  it('lists what the draft decided, what passed unasked and the scene times', async () => {
    const questions: readonly StudioQuestionView[] = await sceneQuestions('001-harbor');

    expect(keysOf(questions)).toEqual([
      'confirmation:c2',
      'confirmation:c3',
      'confirmation:motifs',
      'confirmation:passed',
      'scene:start',
      'scene:appointments',
    ]);
    expect(questions[0]).toMatchObject({
      text: '확정 사실: 모의 사실: 초고가 정한 신상 (아는 인물: 하나)',
      choices: [
        { number: 1, label: '받는다' },
        { number: 2, label: '숨은 일로 연대기에 적는다' },
        { number: 3, label: '버린다' },
      ],
    });
    expect(questions[0]?.notes[0]).toBe('근거: 초고가 새로 정함 · 비트 2 · 1일째 밤');
    expect(questions[2]?.picks).toMatchObject({ mode: 'keep' });
    expect(questions[2]?.picks?.items).toHaveLength(2);
    expect(questions[3]?.picks).toMatchObject({ mode: 'drop' });
    expect(keysOf(await sceneQuestions('002-market'))).toEqual(['scene:start', 'scene:appointments']);
  });

  it('settles a draft one answer at a time until the next scene may be written', async () => {
    expect(linesOf(await answerScene('confirmation', 'c2', { kind: 'choice', number: 1 }))).toBe('받았습니다: 모의 사실: 초고가 정한 신상');
    expect(stateOf('001-harbor')).toContain('open: 2');
    expect(linesOf(await answerScene('confirmation', 'c3', { kind: 'written', text: '두 사람은 반말을 쓴다' }))).toContain('받았습니다: 두 사람은 반말을 쓴다');
    linesOf(await answerScene('confirmation', 'motifs', { kind: 'picks', numbers: [2] }));
    const reviewed: StudioQuestionAnswerResult = await answerScene('confirmation', 'passed', { kind: 'picks', numbers: [] });

    expect(reviewed.ok && keysOf(reviewed.set.questions)).toEqual(['scene:start', 'scene:appointments']);
    const state: string = stateOf('001-harbor');
    expect(state).not.toContain('open:');
    expect(state).toContain('두 사람은 반말을 쓴다');
    expect(state).toContain('젖은 장화');
    expect(state).not.toContain('낡은 등불');
    const next: Outcome = await cli('draft', 'generate', '002-market', '--no-revise');
    expect(next.exitCode, next.text).toBe(0);
  });

  it('keeps a secret in the chronology and drops what the draft got wrong', async () => {
    expect(linesOf(await answerScene('confirmation', 'c2', { kind: 'choice', number: 2 }))).toContain('연대기');
    expect(readFileSync(join(workspace, '.storyboard', 'chronology.yaml'), 'utf8')).toContain('secret-001-harbor-c2');
    expect(linesOf(await answerScene('confirmation', 'c3', { kind: 'choice', number: 3 }))).toContain('버렸습니다: 모의 관계: 서로 존댓말을 쓴다');

    const state: string = stateOf('001-harbor');
    expect(state).not.toContain('초고가 정한 신상');
    expect(state).not.toContain('서로 존댓말을 쓴다');
  });

  it('writes when the scene starts and that it has no appointments', async () => {
    expect(linesOf(await answerScene('scene', 'start', { kind: 'choice', number: 2 }))).toMatch(/^씬 카드에 적었습니다: .*아침/);
    expect(linesOf(await answerScene('scene', 'appointments', { kind: 'choice', number: 1 }))).toBe(
      '약속이 없다고 적어 두었습니다. 다시 묻지 않습니다.',
    );

    expect(keysOf(await sceneQuestions('001-harbor'))).not.toContain('scene:start');
    expect(keysOf(await sceneQuestions('001-harbor'))).not.toContain('scene:appointments');
  });

  it('refuses an answer that does not fit the question and changes nothing', async () => {
    const before: string = stateOf('001-harbor');
    const refusals: readonly StudioQuestionAnswerResult[] = [
      await answerScene('confirmation', 'c2', { kind: 'picks', numbers: [1] }),
      await answerScene('confirmation', 'motifs', { kind: 'choice', number: 1 }),
      await answerScene('confirmation', 'passed', { kind: 'choice', number: 1 }),
      await answerScene('confirmation', 'c9', { kind: 'choice', number: 1 }),
      await answerScene('confirmation', 'c2', { kind: 'choice', number: 4 }),
      await application.studioQuestions.answer(root(), { scope: { kind: 'project' }, kind: 'scene', id: 'start', answer: { kind: 'choice', number: 1 } }),
    ];

    expect(refusals.map(({ ok }) => ok)).toEqual([false, false, false, false, false, false]);
    expect(stateOf('001-harbor')).toBe(before);
    expect((await application.studioQuestions.list(root(), { kind: 'scene', stem: '009-nowhere' })).ok).toBe(false);
  });

  it('takes and drops chronology proposals for the work', async () => {
    expect((await cli('chronology', 'propose')).exitCode).toBe(0);
    const listed: StudioQuestionListing = await application.studioQuestions.list(root(), { kind: 'project' });
    const proposals: readonly StudioQuestionView[] = listed.ok ? listed.set.questions : [];
    expect(proposals.length).toBeGreaterThan(1);
    expect(proposals.every(({ kind, choices }) => kind === 'chronology' && choices.length === 2)).toBe(true);

    const [first, second] = proposals;
    const taken: StudioQuestionAnswerResult = await application.studioQuestions.answer(root(), {
      scope: { kind: 'project' },
      kind: 'chronology',
      id: first?.id ?? '',
      answer: { kind: 'choice', number: 1 },
    });
    const dropped: StudioQuestionAnswerResult = await application.studioQuestions.answer(root(), {
      scope: { kind: 'project' },
      kind: 'chronology',
      id: second?.id ?? '',
      answer: { kind: 'choice', number: 2 },
    });

    expect(linesOf(taken)).toContain('연대기에 받았습니다');
    expect(linesOf(dropped)).toContain('버렸습니다 (다시 제안하지 않습니다)');
    expect(dropped.ok && dropped.set.questions.length).toBe(proposals.length - 2);
  });
});
