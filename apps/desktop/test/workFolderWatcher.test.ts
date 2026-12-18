import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { WorkChange } from '@storyboard/story-rpc-host';

import { WorkFolderWatcher } from '@/main/workFolderWatcher';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

const settleMs: number = 50;
const watcherTestTimeoutMs: number = 30000;

function sleep(durationMs: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, durationMs));
}

async function writeUntilWatcherReports(filePath: string, changes: readonly WorkChange[]): Promise<void> {
  const retryEveryMs: number = 200;
  for (let attempt: number = 0; changes.length === 0; attempt += 1) {
    fs.writeFileSync(filePath, String(attempt));
    await sleep(retryEveryMs);
  }
}

function waitFor(condition: () => boolean, timeoutMs: number = 10000): Promise<void> {
  const startedAt: number = Date.now();
  return new Promise((resolve, reject) => {
    const poll = (): void => {
      if (condition()) {
        resolve();
      } else if (Date.now() - startedAt > timeoutMs) {
        reject(new Error('조건을 기다리다 시간이 지났습니다.'));
      } else {
        setTimeout(poll, 20);
      }
    };
    poll();
  });
}

describe('WorkFolderWatcher', () => {
  it('reports a burst of changes once per kind after they settle', async () => {
    const folder: string = fs.mkdtempSync(path.join(os.tmpdir(), 'storyboard-watch-'));
    temporaryDirectories.push(folder);
    fs.mkdirSync(path.join(folder, 'draft'));
    fs.mkdirSync(path.join(folder, 'character'));
    const changes: WorkChange[] = [];
    const watch = new WorkFolderWatcher({
      folderPath: folder,
      settleMs,
      onChange: (change: WorkChange): void => {
        changes.push(change);
      },
    }).start();
    await writeUntilWatcherReports(path.join(folder, 'draft', 'warm-up.md'), changes);
    await sleep(settleMs * 4);
    changes.splice(0);

    fs.writeFileSync(path.join(folder, 'draft', '001.md'), 'a');
    fs.writeFileSync(path.join(folder, 'draft', '001.md'), 'ab');
    fs.writeFileSync(path.join(folder, 'character', 'card.yaml'), 'x');
    await waitFor(() => changes.length >= 2);
    watch.dispose();

    expect([...changes].sort()).toEqual(['cards.listChanged', 'scenes.listChanged']);
  }, watcherTestTimeoutMs);
});
