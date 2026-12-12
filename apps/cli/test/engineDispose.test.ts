import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ISqlDatabase } from '@storyboard/story-host';
import type { StoryUri } from '@storyboard/story-format';
import { CommandDispatcher } from '@/commands/commandDispatcher';
import { readWorkspaceView } from '@/tui/workspaceView';

interface DatabaseTally {
  opened: number;
  closed: number;
}

const tally: DatabaseTally = vi.hoisted((): DatabaseTally => ({ opened: 0, closed: 0 }));

vi.mock('@storyboard/story-host-node', async (importOriginal) => {
  const actual: typeof import('@storyboard/story-host-node') = await importOriginal();

  class CountingSqlDatabaseHost extends actual.NodeSqlDatabaseHost {
    public override async open(uri: StoryUri): Promise<ISqlDatabase> {
      const database: ISqlDatabase = await super.open(uri);
      tally.opened += 1;
      const closeDatabase: () => void = database.close.bind(database);
      database.close = (): void => {
        tally.closed += 1;
        closeDatabase();
      };
      return database;
    }
  }

  return { ...actual, NodeSqlDatabaseHost: CountingSqlDatabaseHost };
});

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

let home: string;
let cwd: string;

function createDispatcher(): CommandDispatcher {
  return new CommandDispatcher({
    version: '0',
    cwd,
    isInteractive: false,
    createLogger: () => silentLogger,
  });
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'storyboard-dispose-home-'));
  cwd = mkdtempSync(join(tmpdir(), 'storyboard-dispose-cwd-'));
  vi.stubEnv('STORYBOARD_HOME', home);
  tally.opened = 0;
  tally.closed = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
  rmSync(cwd, { recursive: true, force: true });
});

describe('closing the engine after a run', () => {
  it('closes every cache database a command opened once the command is done', async () => {
    await createDispatcher().dispatch(['init', '--title', '닫기']);
    const status = await createDispatcher().dispatch(['status', '--json']);

    expect(status.exitCode).toBe(0);
    expect(tally.opened).toBeGreaterThan(0);
    expect(tally.closed).toBe(tally.opened);
  });

  it('closes the cache database the TUI opens to draw the workspace view', async () => {
    await createDispatcher().dispatch(['init', '--title', '닫기']);
    const openedBeforeView: number = tally.opened;

    await readWorkspaceView(cwd, '0');

    expect(tally.opened).toBeGreaterThan(openedBeforeView);
    expect(tally.closed).toBe(tally.opened);
  });
});
