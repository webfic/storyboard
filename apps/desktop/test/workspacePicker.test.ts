import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { WorkspacePicker } from '@/main/workspacePicker';

const temporaryDirectories: string[] = [];

function createTemporaryDirectory(): string {
  const directory: string = fs.mkdtempSync(path.join(os.tmpdir(), 'storyboard-desktop-'));
  temporaryDirectories.push(directory);
  return directory;
}

function createPicker(home: string, pickedPaths: readonly string[]): WorkspacePicker {
  return new WorkspacePicker({
    storyboardHome: home,
    dialog: {
      showOpenDialog: async () => ({ canceled: pickedPaths.length === 0, filePaths: [...pickedPaths] }),
    } as never,
  });
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('WorkspacePicker', () => {
  it('remembers the work the writer chose and offers it next time', async () => {
    const home: string = createTemporaryDirectory();
    const work: string = createTemporaryDirectory();

    expect(await createPicker(home, [work]).choose()).toBe(work);
    expect(createPicker(home, []).lastWorkPath()).toBe(work);
    expect(fs.existsSync(path.join(home, 'desktop.json'))).toBe(true);
  });

  it('forgets nothing when the writer cancels the dialog', async () => {
    const home: string = createTemporaryDirectory();

    expect(await createPicker(home, []).choose()).toBeUndefined();
    expect(createPicker(home, []).lastWorkPath()).toBeUndefined();
  });

  it('does not offer a work folder that is gone', async () => {
    const home: string = createTemporaryDirectory();
    const work: string = createTemporaryDirectory();
    await createPicker(home, [work]).choose();
    fs.rmSync(work, { recursive: true, force: true });

    expect(createPicker(home, []).lastWorkPath()).toBeUndefined();
  });
});
