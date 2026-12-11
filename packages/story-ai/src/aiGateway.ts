import type { AiProviderId, AiTaskName, UsageRecord } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { IStoryboardLogger, IUsageSink } from '@storyboard/story-host';
import type { TaskAiConfigResolved } from '@storyboard/story-settings';

import { StoryboardAiService } from '#ai/services/AiService';
import type { AiProviderRegistry } from '#ai/providers/providerRegistry';
import type { UsageMeter } from '#ai/rules/usageMeter';
import type { GenerationTraceRecorder } from '#ai/stores/generationTraceRecorder';
import type { UsageLedgerRecorder } from '#ai/stores/usageLedgerRecorder';

export interface AiGatewayDependencies {
  readonly providerRegistry: AiProviderRegistry;
  readonly usageSink: IUsageSink;
  readonly logger: IStoryboardLogger;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly usageMeter: UsageMeter;
  readonly usageLedger: UsageLedgerRecorder;
}

export class AiGateway {
  public constructor(private readonly dependencies: AiGatewayDependencies) {}

  public get registry(): AiProviderRegistry {
    return this.dependencies.providerRegistry;
  }

  public get traces(): GenerationTraceRecorder {
    return this.dependencies.traceRecorder;
  }

  public get usage(): UsageMeter {
    return this.dependencies.usageMeter;
  }

  public get ledger(): UsageLedgerRecorder {
    return this.dependencies.usageLedger;
  }

  public createService(workspaceUri: StoryUri): StoryboardAiService {
    const { providerRegistry, usageSink, logger, traceRecorder } = this.dependencies;

    return new StoryboardAiService(providerRegistry, {
      onUsage: (record): void => {
        const stage: string | undefined = traceRecorder.currentStageOf(workspaceUri);
        const stagedRecord: UsageRecord = stage === undefined ? record : { ...record, stage };
        void usageSink.record(workspaceUri, stagedRecord).catch((error: unknown) => {
          logger.error('사용량 기록에 실패했습니다.', error);
        });
      },
      onCall: (observation): void => {
        void traceRecorder.recordCall(workspaceUri, observation);
      },
    });
  }

  public getTaskProvider(taskName: AiTaskName): AiProviderId {
    return this.dependencies.providerRegistry.getTaskProvider(taskName);
  }

  public getTaskAiConfig(taskName: AiTaskName): TaskAiConfigResolved {
    return this.dependencies.providerRegistry.getTaskAiConfig(taskName);
  }

}
