import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

let home: string;
let workspace: string;

function deps(): DispatchDependencies {
  return { version: '0.0.0', cwd: workspace, isInteractive: false, createLogger: () => silentLogger };
}

async function messageOf(...args: string[]): Promise<string> {
  const result = await new CommandDispatcher(deps()).dispatch([...args, '--json']);
  const parsed = JSON.parse(result.stdout || result.stderr) as { ok?: boolean; message?: string };
  expect(parsed.ok, `${args.join(' ')}: ${parsed.message ?? ''}`).toBe(true);
  return parsed.message ?? '';
}

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-marks-home-'));
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-marks-ws-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));
  await messageOf('init', '--title', '표시 시험', '--genre', '미스터리');
  await writeSceneBundleFromYaml(workspace, 'type: scene\nid: 001-harbor\nbeats:\n  - 하나가 항구에 선다\n');
  await writeSceneBundleFromYaml(workspace, 'type: scene\nid: 002-station\nbeats:\n  - 하나가 역에 내린다\n');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('the marks of writing commands (#349)', () => {
  it('leaves the ✓ of the first line to the terminal view', async () => {
    const messages: readonly string[] = [
      await messageOf('card', 'create', 'character', '등대지기의 손녀', '--name', '하나', '--id', 'hana'),
      await messageOf('card', 'create', 'background', '바닷가 항구', '--name', '항구', '--id', 'harbor'),
      await messageOf('card', 'set', 'hana', 'traits', '몰리면 먼저 웃는다'),
      await messageOf('card', 'unset', 'hana', 'traits', '몰리면 먼저 웃는다'),
      await messageOf('card', 'remove', 'harbor'),
      await messageOf('scene', 'create', '하나가 등대에 오른다', '--name', 'lighthouse'),
      await messageOf('scene', 'move', '003', '--after', '001'),
      await messageOf('scene', 'remove', '002'),
      await messageOf('chronology', 'place', '001', '1'),
      await messageOf('chronology', 'event', 'add', 'letter', '--when', '7년 전', '--what', '편지를 숨긴다', '--who', 'hana'),
      await messageOf('chronology', 'propose'),
      await messageOf('chronology', 'take', '--all'),
    ];

    for (const message of messages) {
      expect(message.startsWith('✓'), message).toBe(false);
    }
  });
});
