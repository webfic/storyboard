import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { SaveDraftEditResult } from '@storyboard/story-app';
import type { SceneListItem } from '@storyboard/story-contracts';
import { type Draft, parseDraft } from '@storyboard/story-format';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommandDispatcher } from '@/commands/commandDispatcher';
import type { DispatchResult } from '@/commands/dispatchContract';
import { createCliContainer, type CliContainer } from '@/container';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};
const stem: string = '001-opening';

let home: string;
let workspace: string;
let container: CliContainer;

async function dispatch(...args: string[]): Promise<DispatchResult> {
  return await new CommandDispatcher({
    version: '0.0.0',
    cwd: workspace,
    isInteractive: false,
    createLogger: () => silentLogger,
  }).dispatch(args);
}

async function saveFromTheScreen(body: string): Promise<SaveDraftEditResult> {
  return await container.drafts.saveEdit({
    workspaceRoot: container.workspaceRoot,
    sceneStem: stem,
    body,
    shouldCreateMissing: true,
  });
}

async function changeTheScene(): Promise<DispatchResult> {
  return await dispatch('scene', 'set', stem, '--beat', '2', '--text', '하나가 등대에 오른다');
}

async function sceneStatus(): Promise<SceneListItem['status'] | undefined> {
  return (await container.drafts.listScenes(container.workspaceRoot))[0]?.status;
}

function draftFile(): string {
  return join(workspace, 'draft', `${stem}.md`);
}

function readWrittenDraft(): Draft {
  return parseDraft(readFileSync(draftFile(), 'utf8'));
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-hand-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-hand-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));
  expect((await dispatch('init', '--title', '손으로 쓰기')).exitCode).toBe(0);
  expect(
    (await dispatch('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana')).exitCode,
  ).toBe(0);
  await writeSceneBundleFromYaml(
    workspace,
    [
      'type: scene',
      `id: ${stem}`,
      'characters:',
      '  - hana',
      'beats:',
      '  - 하나가 항구에 선다',
      '  - 하나가 불빛을 본다',
      '',
    ].join('\n'),
  );
  container = createCliContainer({
    workspacePath: workspace,
    logger: silentLogger,
    canPrompt: false,
    version: '0.0.0',
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('a first draft written by hand', () => {
  it('is kept as a file that names no AI', async () => {
    expect(await saveFromTheScreen('하나는 항구에 섰다.\n')).toEqual({ ok: true, kind: 'saved' });

    const written: Draft = readWrittenDraft();
    expect(written.body).toBe('하나는 항구에 섰다.\n');
    expect(written.sceneStem).toBe(stem);
    expect(written.format).toBe('novel');
    expect(written.providerId).toBeUndefined();
    expect(await sceneStatus()).toBe('ready');
  });

  it('is not replaced by generation until the scene card changes', async () => {
    await saveFromTheScreen('하나는 항구에 섰다.\n');
    await saveFromTheScreen('하나는 항구에 섰다. 바람이 불었다.\n');

    expect((await dispatch('draft', 'generate', '--all', '--no-revise')).exitCode).toBe(0);
    expect(readWrittenDraft().body).toBe('하나는 항구에 섰다. 바람이 불었다.\n');

    expect((await changeTheScene()).exitCode).toBe(0);
    expect(await sceneStatus()).toBe('stale');
    expect((await dispatch('draft', 'generate', '--all', '--no-revise')).exitCode).toBe(0);
    expect(readWrittenDraft().body).not.toContain('바람이 불었다');
    expect(readWrittenDraft().providerId).toBe('mock');
  });

  it('wins over what is left of a draft that was deleted', async () => {
    expect((await dispatch('draft', 'generate', stem, '--no-revise')).exitCode).toBe(0);
    rmSync(draftFile());
    expect((await changeTheScene()).exitCode).toBe(0);

    await saveFromTheScreen('다시 손으로 쓴 글.\n');

    expect(await sceneStatus()).toBe('ready');
    expect((await dispatch('draft', 'generate', '--all', '--no-revise')).exitCode).toBe(0);
    expect(readWrittenDraft().body).toBe('다시 손으로 쓴 글.\n');
  });

  it('still lets the story state be read from it', async () => {
    await saveFromTheScreen('하나는 항구에 섰다.\n');

    const recorded: DispatchResult = await dispatch('state', 'generate', '--json');

    expect(recorded.exitCode).toBe(0);
    expect(JSON.parse(recorded.stdout).data).toMatchObject({ recorded: [stem], kept: [] });
  });

  it('makes no file for blank text or for a scene that is gone', async () => {
    expect(await saveFromTheScreen('  \n')).toEqual({ ok: true, kind: 'unchanged' });
    expect(existsSync(draftFile())).toBe(false);

    expect(
      await container.drafts.saveEdit({
        workspaceRoot: container.workspaceRoot,
        sceneStem: '009-nowhere',
        body: '갈 곳 없는 글',
        shouldCreateMissing: true,
      }),
    ).toEqual({ ok: false, kind: 'missing' });
  });
});
