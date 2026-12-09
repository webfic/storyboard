import type { IStoryboardLogger, IUsageSink } from '@storyboard/story-host';

export function recordUsageWithoutFailingPaidGeneration(
  sinks: readonly (IUsageSink | undefined)[],
  logger: IStoryboardLogger,
): IUsageSink {
  const presentSinks: readonly IUsageSink[] = sinks.filter(
    (sink): sink is IUsageSink => sink !== undefined,
  );

  return {
    record: async (workspaceRoot, usage): Promise<void> => {
      for (const sink of presentSinks) {
        try {
          await sink.record(workspaceRoot, usage);
        } catch (error) {
          logger.error('사용량 기록에 실패했습니다.', error);
        }
      }
    },
  };
}
