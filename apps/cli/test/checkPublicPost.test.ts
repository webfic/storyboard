import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const hookPath: string = fileURLToPath(
  new URL('../../../.claude/hooks/checkPublicPost.mjs', import.meta.url),
);
const homePath: string = ['', 'home', 'writer', 'ws'].join('/');
const exitCodeOnBlock: number = 2;

function runHook(command: string): number | null {
  const run: SpawnSyncReturns<string> = spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  });
  return run.status;
}

describe('the public post hook (#316)', () => {
  it('lets a clean commit through when a later command on the line names a home path', () => {
    expect(
      runHook(`git commit -q -s -m "docs: Fix a typo" && cd ${homePath} && gh issue list -R webfic/storyboard`),
    ).toBe(0);
    expect(runHook(`git commit -q -m "docs: Fix a typo" 2>&1 | tail -1; cd ${homePath}`)).toBe(0);
  });

  it('lets the commit alone and a home path before the verb through', () => {
    expect(runHook('git commit -q -s -m "docs: Fix a typo"')).toBe(0);
    expect(runHook(`cd ${homePath} && git commit -q -s -m "docs: Fix a typo"`)).toBe(0);
  });

  it('still checks a second publishing command later on the same line', () => {
    expect(
      runHook(`git commit -q -m "docs: Fix a typo" && gh issue create --title t --body "see ${homePath}"`),
    ).toBe(exitCodeOnBlock);
    expect(
      runHook(`gh api repos/webfic/storyboard/issues && gh issue comment 1 --body "${homePath}"`),
    ).toBe(exitCodeOnBlock);
  });

  it('keeps a commit message written as a here-document inside the checked text', () => {
    const inSubstitution: string = `git commit -m "$(cat <<'EOF'\nfix: Something\n\nIt's in ${homePath}\nEOF\n)"`;
    const asStandardInput: string = `git commit -F - <<'EOF'\nfix: Something\n${homePath}\nEOF\necho done`;
    const cleanBody: string = `git commit -F - <<'EOF'\nfix: Something\nEOF\ncd ${homePath}`;

    expect(runHook(inSubstitution)).toBe(exitCodeOnBlock);
    expect(runHook(asStandardInput)).toBe(exitCodeOnBlock);
    expect(runHook(cleanBody)).toBe(0);
  });

  it('checks to the end of the line when the line does not close', () => {
    expect(runHook(`git commit -m "docs: Fix && cd ${homePath}`)).toBe(exitCodeOnBlock);
  });
});
