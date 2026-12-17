import type { CommandOutcome } from '@/commands/outcome';
import { renderChronologyFindings } from '@/commands/chronology/chronologyViews';
import { failure, success } from '@/commands/outcomes';
import type { ChronologyEditResult } from '@storyboard/story-app';

export function chronologyEditOutcome(result: ChronologyEditResult, done: string): CommandOutcome {
  if (!result.ok) {
    return failure(result.message);
  }

  const findings: readonly string[] = renderChronologyFindings(result.view);
  return success(
    [`✓ ${done}`, ...(findings.length === 0 ? [] : ['', ...findings])].join('\n'),
    { chronology: result.view.chronology, findings: result.view.findings },
  );
}
