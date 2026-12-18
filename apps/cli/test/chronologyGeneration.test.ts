import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

import { CommandDispatcher, type DispatchDependencies } from '@/commands/commandDispatcher';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

const toldText: string = '준이 낡은 배를 고친다';
const secretText: string = '준이 등대 열쇠를 바다에 버린다';

interface GeneratedSceneData {
  readonly cached: boolean;
  readonly warnings: readonly unknown[];
  readonly traceRunId?: string;
}

interface TracedCall {
  readonly taskName: string;
  readonly prompt: string;
}

interface TraceCallFile {
  readonly taskName: string;
  readonly messages: readonly { readonly hash: string }[];
}

let home: string;
let workspace: string;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function cli(...args: string[]): Promise<string> {
  const result = await new CommandDispatcher(deps()).dispatch(args);
  expect(result.exitCode, `${args.join(' ')}: ${result.stdout}${result.stderr}`).toBe(0);
  return result.stdout;
}

async function generate(stem: string, ...extraArgs: string[]): Promise<GeneratedSceneData> {
  const params: string = join(workspace, 'trace.json');
  writeFileSync(params, JSON.stringify({ 'trace.enabled': true }));
  const stdout: string = await cli('draft', 'generate', stem, '--json', '--params', params, ...extraArgs);
  return (JSON.parse(stdout) as { data: GeneratedSceneData }).data;
}

function traceRunDirectory(runId: string | undefined): string {
  return join(workspace, ...STORYBOARD_RELATIVE_PATHS.traceDirectory.split('/'), runId ?? '');
}

function readTracedCalls(run: string): TracedCall[] {
  const callsDirectory: string = join(run, 'calls');
  return readdirSync(callsDirectory)
    .sort()
    .map((file) => {
      const call: TraceCallFile = JSON.parse(readFileSync(join(callsDirectory, file), 'utf8')) as TraceCallFile;
      const prompt: string = call.messages
        .map(({ hash }) => readFileSync(join(run, 'blobs', `${hash}.txt`), 'utf8'))
        .join('\n');
      return { taskName: call.taskName, prompt };
    });
}

async function writeScene(stem: string, characters: readonly string[], beat: string): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', `id: ${stem}`, 'characters:', ...characters.map((id) => `  - ${id}`), 'beats:', `  - ${beat}`, ''].join(
      '\n',
    ),
  );
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-chronology-generation-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-chronology-generation-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  await cli('init', '--title', '연대기 시험', '--genre', '미스터리');
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  await cli('card', 'create', 'character', '항구의 목수', '--name', '준', '--id', 'jun');
  await writeScene('001-harbor', ['hana', 'jun'], '하나와 준이 항구에서 헤어진다');
  await writeScene('002-market', ['hana', 'jun'], '하나가 시장에서 준을 다시 만난다');
  await writeScene('003-lighthouse', ['hana'], '하나가 등대에 오른다');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

async function writeChronology(): Promise<void> {
  await cli('chronology', 'place', '001', '1');
  await cli('chronology', 'place', '002', '3');
  await cli('chronology', 'event', 'add', 'boat', '--when', '2일째', '--what', toldText, '--who', 'jun');
  await cli(
    'chronology', 'event', 'add', 'keys',
    '--when', '2일째', '--what', secretText, '--who', 'jun', '--reveal', '003-lighthouse',
  );
}

describe('the chronology in generation (#339)', () => {
  it('finds the secret in no writing prompt, only in the checks, and tells the rest to the skeleton', async () => {
    await writeChronology();

    const generated: GeneratedSceneData = await generate('002-market', '--force');
    const run: string = traceRunDirectory(generated.traceRunId);
    await vi.waitFor(() => expect(existsSync(join(run, 'plan.json'))).toBe(true));
    const calls: readonly TracedCall[] = readTracedCalls(run);
    const withSecret: readonly string[] = calls.filter(({ prompt }) => prompt.includes(secretText)).map(({ taskName }) => taskName);
    const withTold: readonly string[] = calls.filter(({ prompt }) => prompt.includes(toldText)).map(({ taskName }) => taskName);

    expect(calls.length).toBeGreaterThan(5);
    expect(withSecret.length).toBeGreaterThan(0);
    expect([...new Set(withSecret)].sort()).toEqual(['continuityCheck', 'storyStateUpdate']);
    expect(withTold).toContain('sceneSkeleton');
    expect(calls.find(({ taskName }) => taskName === 'sceneSkeleton')?.prompt).toContain('앞 씬과의 사이: 이틀 뒤');
    expect(JSON.parse(readFileSync(join(run, 'plan.json'), 'utf8'))).toMatchObject({
      chronology: {
        gap: '앞 씬과의 사이: 이틀 뒤',
        told: [{ event: 'boat', line: expect.stringContaining(toldText) }],
        checkOnly: [{ event: 'keys', line: expect.stringContaining(secretText), why: 'secret' }],
      },
    });
  });

  it('names the cast of the timetable in the plan, so a trace reader needs no card', async () => {
    await writeScene('002-market', ['hana', 'jun'], "{text: 하나가 시장에서 준을 만난다, time: {day: 1, clock: '09:00', from: author}, cast: [hana, jun]}");

    const generated: GeneratedSceneData = await generate('002-market', '--force', '--no-revise');
    const run: string = traceRunDirectory(generated.traceRunId);
    await vi.waitFor(() => expect(existsSync(join(run, 'plan.json'))).toBe(true));

    expect(JSON.parse(readFileSync(join(run, 'plan.json'), 'utf8'))).toMatchObject({
      timetable: [{ number: 1, presences: [{ who: 'hana' }, { who: 'jun' }] }],
      castNames: { hana: '하나', jun: '준' },
    });
  });

  it('keeps the prompts and the plan of a work without a chronology as they were', async () => {
    const generated: GeneratedSceneData = await generate('002-market', '--force');
    const run: string = traceRunDirectory(generated.traceRunId);
    await vi.waitFor(() => expect(existsSync(join(run, 'plan.json'))).toBe(true));

    expect(readTracedCalls(run).some(({ prompt }) => prompt.includes('[씬 사이]') || prompt.includes('[밝히지 않은 일]'))).toBe(false);
    expect(JSON.parse(readFileSync(join(run, 'plan.json'), 'utf8'))).not.toHaveProperty('chronology');
  });

  it('makes the draft stale when the chronology changes what the scene is told', async () => {
    await writeChronology();
    await generate('002-market', '--force', '--no-revise');

    expect((await generate('002-market', '--no-revise')).cached).toBe(true);

    await cli('chronology', 'event', 'set', 'boat', '--what', '준이 새 배를 산다');

    expect((await generate('002-market', '--no-revise')).cached).toBe(false);
  });

  it('agrees with the staleness of scene list until the chronology changes', async () => {
    await writeChronology();
    await generate('002-market', '--force', '--no-revise');
    const statusOf = async (): Promise<string | undefined> => {
      const listed = JSON.parse(await cli('scene', 'list', '--json')) as {
        data: { scenes: readonly { stem: string; draft: string }[] };
      };
      return listed.data.scenes.find(({ stem }) => stem === '002-market')?.draft;
    };

    expect(await statusOf()).toBe('ready');

    await cli('chronology', 'event', 'set', 'boat', '--what', '준이 새 배를 산다');

    expect(await statusOf()).toBe('stale');
  });
});
