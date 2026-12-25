import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ParsedArguments } from '@/cliArguments';
import { ConfigSetCommand } from '@/commands/config/configSetCommand';
import { ConfigShowCommand } from '@/commands/config/configShowCommand';
import { ConfigUnsetCommand } from '@/commands/config/configUnsetCommand';
import { DoctorChecks } from '@/commands/doctorChecks';
import type { CommandOutcome } from '@/commands/outcome';
import { createCliContainer } from '@/container';
import { measureWidth } from '@/terminal/width';

interface ShownRow {
  readonly key: string;
  readonly value: unknown;
  readonly origin: string;
}

const stageKey: string = 'generation.calls.together';
const providerKey: string = 'providers.claude.callsTogether';

let home: string;
let workspace: string;

function args(positionals: string[], flags: ParsedArguments['flags'] = {}): ParsedArguments {
  return { path: [], flags, positionals };
}

function container(): ReturnType<typeof createCliContainer> {
  return createCliContainer({
    workspacePath: workspace,
    logger: {
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
      show: () => undefined,
    },
    canPrompt: false,
    version: '0.0.0',
  });
}

async function set(key: string, value: string): Promise<CommandOutcome> {
  return await new ConfigSetCommand().execute({ container: container(), args: args([key, value]) });
}

async function readRow(key: string): Promise<ShownRow | undefined> {
  const shown: CommandOutcome = await new ConfigShowCommand().execute({
    container: container(),
    args: args([]),
  });
  const { rows } = shown.data as { readonly rows: readonly ShownRow[] };

  return rows.find((row) => row.key === key);
}

async function readDoctorLine(): Promise<string | undefined> {
  const checks = await new DoctorChecks(container()).provider();

  return checks.find((check) => check.label === '함께 보내는 호출')?.detail;
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-calls-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-calls-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(
    join(home, 'config.json'),
    JSON.stringify({ ai: { provider: { default: 'claude' } } }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('how many calls go together (#389)', () => {
  it('sends four calls a stage and holds no provider back while nothing is set', async () => {
    expect(container().settings.reader.getCallLimits()).toEqual({ stage: 4, providers: {} });
    expect(await readRow(stageKey)).toMatchObject({ value: 4, origin: '기본값' });
    expect(await readRow(providerKey)).toEqual({ key: providerKey, value: null, origin: '기본값' });
    expect(await readDoctorLine()).toBe(
      '한 단계 4건 (출처: 기본값) · claude 제한 없음 (출처: 기본값)',
    );
  });

  it('keeps the origin column straight and leaves out a provider without a model', async () => {
    const shown: CommandOutcome = await new ConfigShowCommand().execute({
      container: container(),
      args: args([]),
    });
    const lines: string[] = (shown.message ?? '').split('\n');
    const originColumns: number[] = [stageKey, providerKey].map((key) => {
      const line: string = lines.find((candidate) => candidate.startsWith(key)) ?? '';
      return measureWidth(line.slice(0, line.indexOf('기본값')));
    });

    expect(originColumns[0]).toBeGreaterThan(0);
    expect(originColumns[0]).toBe(originColumns[1]);
    expect(await readRow('providers.mock.callsTogether')).toBeUndefined();
  });

  it('shows both values and where they come from once they are set', async () => {
    expect((await set(stageKey, '6')).ok).toBe(true);
    expect((await set(providerKey, '2')).ok).toBe(true);

    expect(container().settings.reader.getCallLimits()).toEqual({
      stage: 6,
      providers: { claude: 2 },
    });
    expect(await readRow(stageKey)).toMatchObject({ value: 6, origin: '공통' });
    expect(await readRow(providerKey)).toEqual({ key: providerKey, value: 2, origin: '공통' });
    expect(await readDoctorLine()).toBe('한 단계 6건 (출처: 공통) · claude 2건 (출처: 공통)');
  });

  it.each([
    [stageKey, '0'],
    [stageKey, '9'],
    [providerKey, '0'],
    [providerKey, '9'],
    [providerKey, '2.5'],
    [providerKey, 'many'],
    [providerKey, ''],
  ])('refuses %s = %j and names the range', async (key, value) => {
    const before: string = readFileSync(join(home, 'config.json'), 'utf8');

    const outcome: CommandOutcome = await set(key, value);

    expect(outcome.ok).toBe(false);
    expect(outcome.message).toContain('1 이상 8 이하');
    expect(readFileSync(join(home, 'config.json'), 'utf8')).toBe(before);
  });

  it('goes back to the default when the value is cleared', async () => {
    await set(providerKey, '2');

    const outcome: CommandOutcome = await new ConfigUnsetCommand().execute({
      container: container(),
      args: args([providerKey]),
    });

    expect(outcome.ok).toBe(true);
    expect(await readRow(providerKey)).toMatchObject({ value: null, origin: '기본값' });
  });

  it('keeps the provider value in the home file even inside a work', async () => {
    mkdirSync(join(workspace, '.storyboard'), { recursive: true });
    writeFileSync(join(workspace, '.storyboard', 'project.json'), '{"id":"w","name":"작품"}');

    await set(providerKey, '2');

    expect(readFileSync(join(home, 'config.json'), 'utf8')).toContain('"callsTogether": 2');
  });
});
