import {
  type UsageAmount,
  type UsageRecord,
  addUsageAmount,
  emptyUsageAmount,
} from '@storyboard/story-contracts';

import { usageAmountOfEntry } from '@storyboard/story-model';
import type { IUsageSink } from '@storyboard/story-host';

export interface UsageMeterSession {
  reading(): UsageAmount;
  records(): readonly UsageRecord[];
  stop(): void;
}

interface ActiveSession {
  amount: UsageAmount;
  readonly records: UsageRecord[];
  readonly onChange?: (reading: UsageAmount) => void;
}

export class UsageMeter {
  private readonly sessions: Set<ActiveSession> = new Set<ActiveSession>();

  public wrap(sink: IUsageSink): IUsageSink {
    return {
      record: async (workspaceRoot, usage): Promise<void> => {
        const amount: UsageAmount = usageAmountOfEntry(usage);

        for (const session of this.sessions) {
          session.amount = addUsageAmount(session.amount, amount);
          session.records.push(usage);
          session.onChange?.(session.amount);
        }

        await sink.record(workspaceRoot, usage);
      },
    };
  }

  public startSession(onChange?: (reading: UsageAmount) => void): UsageMeterSession {
    const session: ActiveSession = {
      amount: emptyUsageAmount(),
      records: [],
      ...(onChange ? { onChange } : {}),
    };
    this.sessions.add(session);

    return {
      reading: () => session.amount,
      records: () => session.records,
      stop: (): void => {
        this.sessions.delete(session);
      },
    };
  }
}

export function isRunBudgetExceeded(reading: UsageAmount, limitUsd: number): boolean {
  return limitUsd > 0 && reading.costUsd >= limitUsd;
}
