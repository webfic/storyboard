import type {
  AiConnectionResult,
  AiGenerateRequest,
  AiGenerateResponse,
  AiProviderId,
  AiProviderStatus,
  AiStreamChunk,
  AiTaskName,
  StoryUri,
  UsageRecord,
} from '@storyboard/story-model';
import type { IStoryboardLogger, IUsageSink } from '@storyboard/story-host';
import type { ConfigBridge, SecretStore, TaskAiConfigResolved } from '@storyboard/story-settings';

import { StoryboardAiService } from '#ai/services/AiService';
import type { FetchLike } from '#ai/providers/chatGptOAuth';
import type { AiProviderRegistry } from '#ai/providers/providerRegistry';
import { ChatGptLoginFlow } from '#ai/providers/chatGptLoginFlow';
import { ChatGptProvider } from '#ai/providers/chatGptProvider';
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
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
}

export interface ChatGptLoginOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  readonly preferredPort?: number;
}

const chatGptProviderId: AiProviderId = 'chatgpt';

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

  public listProviders(): Promise<AiProviderStatus[]> {
    return this.dependencies.providerRegistry.listProviders();
  }

  public checkConnection(providerId: AiProviderId): Promise<AiConnectionResult> {
    return this.dependencies.providerRegistry.checkConnection(providerId);
  }

  public generateWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): Promise<AiGenerateResponse> {
    return this.dependencies.providerRegistry.generateWithProvider(providerId, request, modelOverride);
  }

  public generateStreamWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): AsyncIterable<AiStreamChunk> {
    return this.dependencies.providerRegistry.generateStreamWithProvider(
      providerId,
      request,
      modelOverride,
    );
  }

  public createChatGptLoginFlow(options: ChatGptLoginOptions): ChatGptLoginFlow {
    return new ChatGptLoginFlow({ secretStore: this.dependencies.secretStore, ...options });
  }

  public async createChatGptProvider(fetchImpl?: FetchLike): Promise<ChatGptProvider> {
    const { configBridge, secretStore } = this.dependencies;

    return new ChatGptProvider({
      model: configBridge.getProviderConfig(chatGptProviderId).model,
      connection: await secretStore.getOAuthConnection(chatGptProviderId),
      loadConnection: () => secretStore.getOAuthConnection(chatGptProviderId),
      saveConnection: (connection) => secretStore.setOAuthConnection(chatGptProviderId, connection),
      ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }),
    });
  }
}
