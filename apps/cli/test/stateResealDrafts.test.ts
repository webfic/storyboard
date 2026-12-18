import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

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

async function draftStatus(): Promise<Record<string, unknown>> {
  const listed: Outcome = await cli('scene', 'list');
  const scenes = listed.data['scenes'] as { stem: string; draft: unknown }[];
  return Object.fromEntries(scenes.map(({ stem, draft }) => [stem, draft]));
}

function draftText(stem: string): string {
  return readFileSync(join(workspace, 'draft', `${stem}.md`), 'utf8');
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-reseal-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-reseal-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));

  expect((await cli('init', '--title', '봉인 시험', '--genre', '미스터리')).exitCode).toBe(0);
  await cli('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana');
  for (const [stem, beat] of [
    ['001-market', '하나가 시장에 간다'],
    ['002-bakery', '하나가 빵집에 들른다'],
  ]) {
    await writeSceneBundleFromYaml(workspace, ['type: scene', `id: ${stem}`, 'characters:', '  - hana', 'beats:', `  - ${beat}`, ''].join('\n'));
    expect((await cli('draft', 'generate', stem, '--no-revise')).exitCode).toBe(0);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('state reseal keeps a draft whose inputs changed (#341)', () => {
  it('clears the draft «낡음» in the range, so the next run keeps the draft', async () => {
    expect(await draftStatus()).toEqual({ '001-market': 'ready', '002-bakery': 'ready' });
    await cli('scene', 'set', '001-market', '--beat', '1', '--text', '하나가 빵을 산다');
    await cli('scene', 'set', '002-bakery', '--beat', '1', '--text', '하나가 우유를 산다');
    expect(await draftStatus()).toEqual({ '001-market': 'stale', '002-bakery': 'stale' });
    const kept: string = draftText('001-market');

    const resealed: Outcome = await cli('state', 'reseal', '1');

    expect(resealed.exitCode, resealed.text).toBe(0);
    expect(resealed.data['draftStems']).toEqual(['001-market']);
    expect(resealed.text).toContain('초안 001-market이(가) 지금의 카드·씬에 맞다고 적어 «낡음»을 지웠습니다');
    expect(await draftStatus()).toEqual({ '001-market': 'ready', '002-bakery': 'stale' });

    expect((await cli('draft', 'generate', '001-market', '--no-revise')).exitCode).toBe(0);
    expect(draftText('001-market')).toBe(kept);
  });

  it('reseals every stale draft without a range and says when nothing is left', async () => {
    await cli('scene', 'set', '001-market', '--beat', '1', '--text', '하나가 빵을 산다');
    await cli('scene', 'set', '002-bakery', '--beat', '1', '--text', '하나가 우유를 산다');

    expect((await cli('state', 'reseal')).data['draftStems']).toEqual(['001-market', '002-bakery']);
    expect(await draftStatus()).toEqual({ '001-market': 'ready', '002-bakery': 'ready' });

    const again: Outcome = await cli('state', 'reseal');
    expect(again.text).toBe('다시 봉인할 낡은 항목이 없습니다.');
    expect(again.data).toEqual({ sceneOrders: [], draftStems: [] });
  });
});
