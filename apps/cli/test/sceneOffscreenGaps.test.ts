import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ParsedArguments } from '@/cliArguments';
import { findCommand } from '@/commands/index';
import type { CommandOutcome } from '@/commands/outcome';
import { createCliContainer } from '@/container';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

const silentLogger = { info: () => undefined, warn: () => undefined, error: () => undefined, show: () => undefined };

let home: string;
let workspace: string;
let previousHome: string | undefined;

async function run(
  verb: string,
  positionals: readonly string[] = [],
  flags: Record<string, string | boolean> = {},
): Promise<CommandOutcome> {
  const command = findCommand(verb);
  if (command === undefined) {
    throw new Error(`unknown verb: ${verb}`);
  }
  const parsed: ParsedArguments = { path: verb.split(' '), flags, positionals: [...positionals] };
  const container = createCliContainer({ workspacePath: workspace, logger: silentLogger, canPrompt: false, version: '0.0.0' });
  return await command.execute({ container, args: parsed });
}

function beatsFile(): string {
  return readFileSync(join(workspace, 'scene/001-harbor.card/beats.yaml'), 'utf8');
}

async function writeHarborWithAbsence(): Promise<void> {
  await writeSceneBundleFromYaml(
    workspace,
    ['type: scene', 'id: 001-harbor', 'characters:', '  - hana', '  - jun', 'beats:', '  - 헤어진다.', '  - 혼자 오른다.', '  - 다시 만난다.', ''].join('\n'),
  );
  await run('scene set', ['001-harbor'], { beat: '1', cast: 'hana,jun', place: '항구', time: '오후 4시' });
  await run('scene set', ['001-harbor'], { beat: '2', cast: 'hana', place: '등대', time: '오후 5시' });
  await run('scene set', ['001-harbor'], { beat: '3', cast: 'hana,jun', place: '시장', time: '저녁 8시 반' });
}

beforeEach(async () => {
  previousHome = process.env.STORYBOARD_HOME;
  home = mkdtempSync(join(tmpdir(), 'storyboard-gaps-home-'));
  process.env.STORYBOARD_HOME = home;
  workspace = mkdtempSync(join(tmpdir(), 'storyboard-gaps-ws-'));
  writeFileSync(join(home, 'config.json'), JSON.stringify({ 'ai.provider.default': 'mock' }));
  await run('init', [], { title: '등대' });
  await run('card create', ['character', '궁수'], { name: '하나', id: 'hana' });
  await run('card create', ['character', '어부'], { name: '준', id: 'jun' });
  await run('card create', ['background', '항구'], { name: '항구', id: 'harbor' });
  await run('card create', ['background', '등대'], { name: '등대', id: 'lighthouse' });
  await run('card create', ['background', '시장'], { name: '시장', id: 'market' });
});

afterEach(() => {
  if (previousHome === undefined) {
    delete process.env.STORYBOARD_HOME;
  } else {
    process.env.STORYBOARD_HOME = previousHome;
  }
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

describe('scene plot --gaps (#339)', () => {
  it('fills the gap of a character who leaves and comes back elsewhere, as the agent, and then has nothing left to fill', async () => {
    await writeHarborWithAbsence();
    const before: CommandOutcome = await run('scene show', ['001-harbor']);
    expect(before.message).toContain('동선 확인 1곳');

    const filled: CommandOutcome = await run('scene plot', ['001-harbor'], { gaps: true });

    expect(filled.ok).toBe(true);
    expect(filled.message).toContain('화면 밖 항목 1개를 채웠습니다');
    expect(filled.message).toContain('비트 2 jun: 모의 볼일을 본다');
    expect(filled.message).not.toContain('동선 확인');
    expect(filled.data).toMatchObject({ offscreen: { filled: [{ who: 'jun', beat: 2 }], open: 0 } });
    expect(beatsFile()).toMatch(/offscreen: \[\{who: [^,]+, doing: 모의 볼일을 본다, known: false, from: agent\}\]/);

    const again: CommandOutcome = await run('scene plot', ['001-harbor'], { gaps: true });
    expect(again.message).toContain('비트 3개에 화면 밖이 빈 곳이 없습니다.');
  });

  it('proposes without writing on a dry run, and refuses a scene without beats and --force', async () => {
    await writeHarborWithAbsence();

    const proposed: CommandOutcome = await run('scene plot', ['001-harbor'], { gaps: true, 'dry-run': true });
    expect(proposed.message).toContain('화면 밖 항목 1개를 제안했습니다 (적용하지 않음)');
    expect(beatsFile()).not.toContain('offscreen');

    const forced: CommandOutcome = await run('scene plot', ['001-harbor'], { gaps: true, force: true });
    expect(forced).toMatchObject({ ok: false, message: expect.stringContaining('--force') });

    await writeSceneBundleFromYaml(workspace, ['type: scene', 'id: 002-quay', 'characters:', '  - hana', ''].join('\n'));
    const empty: CommandOutcome = await run('scene plot', ['002-quay'], { gaps: true });
    expect(empty).toMatchObject({ ok: false, message: expect.stringContaining('비트가 없습니다') });
  });
});
