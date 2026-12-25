import {
  acceptsSeed,
  getProviderDisplayName,
  AiProviderError,
  type AiConnectionResult,
  type AiStreamChunk,
  type AiGenerateRequest,
  type AiGenerateResponse,
  type AiProvider,
  type AiProviderId,
  type AiProviderStatus,
  type AiTaskName,
  chooseModelCommand,
  getProviderTransport,
  hiddenProviderRunWarning,
  isHiddenProvider,
  missingProviderMessage,
  replacedModelMessage,
  requiresApiKey,
  requiresSubscriptionRiskNotice,
  riskNotAcknowledgedMessage,
  unknownProviderMessage,
  type PromptVariantId,
} from '@storyboard/story-contracts';
import '#ai/providers/index';
import { CallTurns } from '#ai/providers/callTurns';
import {
  createRegisteredProvider,
  type ProviderClientFactories,
} from '#ai/providers/providerFactory';
import { SecretStore } from '@storyboard/story-settings';
import { RequestDeadline, runWithinDeadline } from '#ai/providers/requestDeadline';
import {
  ConfigBridge,
  type ProviderModelConfig,
  type TaskAiConfigResolved,
} from '@storyboard/story-settings';

export interface AiProviderRegistryOptions extends ProviderClientFactories {
  readonly secretStore: SecretStore;
  readonly configBridge: ConfigBridge;
  readonly requireConfiguredProvider?: boolean;
  readonly onRiskWarning?: (message: string) => void;
  readonly onReplacedModel?: (message: string) => void;
}

function hasRequestDeadline(providerId: AiProviderId): boolean {
  const transport: string = getProviderTransport(providerId);
  return transport === 'http' || transport === 'oauth';
}

async function* streamFromProvider(
  provider: AiProvider,
  request: AiGenerateRequest,
): AsyncIterable<AiStreamChunk> {
  if (provider.generateStream) {
    yield* provider.generateStream(request);
    return;
  }

  const response: AiGenerateResponse = await provider.generate(request);
  if (response.text.length > 0) {
    yield { type: 'text-delta', delta: response.text };
  }
  yield { type: 'done', response };
}

export class AiProviderRegistry {
  public constructor(private readonly options: AiProviderRegistryOptions) {}

  private readonly warnedProviderIds: Set<AiProviderId> = new Set<AiProviderId>();
  private readonly warnedModelSettingKeys: Set<string> = new Set<string>();
  private readonly turnsByProvider: Map<AiProviderId, CallTurns> = new Map<
    AiProviderId,
    CallTurns
  >();

  public async listProviders(): Promise<AiProviderStatus[]> {
    return Promise.all(
      this.options.configBridge
        .getAvailableProviderIds()
        .map((providerId) => this.getProviderStatus(providerId)),
    );
  }

  public async checkConnection(providerId: AiProviderId): Promise<AiConnectionResult> {
    await (await this.createProvider(providerId)).checkConnection();
    return { ok: true };
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const { providerId, model } = this.getTaskAiConfig(request.taskName);
    return this.generateWithProvider(providerId, request, model);
  }

  public getTaskProvider(taskName: AiTaskName): AiProviderId {
    this.assertTaskProviderConfigured(taskName);
    return this.options.configBridge.getTaskProvider(taskName);
  }

  public getTaskAiConfig(taskName: AiTaskName): TaskAiConfigResolved {
    this.assertTaskProviderConfigured(taskName);
    return this.options.configBridge.getTaskAiConfig(taskName);
  }

  public getPromptVariantOverride(): PromptVariantId | undefined {
    return this.options.configBridge.getPromptVariantOverride();
  }

  public isTaskProviderConfigured(taskName: AiTaskName): boolean {
    const { configBridge } = this.options;

    return (
      configBridge.getTaskProviderOverride(taskName) !== null ||
      configBridge.isDefaultProviderConfigured()
    );
  }

  private assertTaskProviderConfigured(taskName: AiTaskName): void {
    if (this.options.requireConfiguredProvider && !this.isTaskProviderConfigured(taskName)) {
      throw new AiProviderError('missing-provider', 'mock', missingProviderMessage);
    }
  }

  public async generateWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): Promise<AiGenerateResponse> {
    const model: string | undefined =
      modelOverride ?? this.findTaskModelFor(request.taskName, providerId);
    const provider: AiProvider = await this.createProvider(providerId, model);
    this.warnReplacedModels(request.taskName);
    const seededRequest: AiGenerateRequest = this.withSeed(providerId, request);

    return await this.turnsOf(providerId).run(async () => {
      request.signal?.throwIfAborted();

      if (!hasRequestDeadline(providerId)) {
        return await provider.generate(seededRequest);
      }

      return await runWithinDeadline(
        providerId,
        this.options.configBridge.getRequestTimeoutMs(),
        (signal) => provider.generate({ ...seededRequest, signal }),
        request.signal,
      );
    });
  }

  public async *generateStreamWithProvider(
    providerId: AiProviderId,
    request: AiGenerateRequest,
    modelOverride?: string,
  ): AsyncIterable<AiStreamChunk> {
    const model: string | undefined =
      modelOverride ?? this.findTaskModelFor(request.taskName, providerId);
    const provider: AiProvider = await this.createProvider(providerId, model);
    this.warnReplacedModels(request.taskName);
    const seededRequest: AiGenerateRequest = this.withSeed(providerId, request);

    yield* this.turnsOf(providerId).runStream(() =>
      hasRequestDeadline(providerId)
        ? this.streamWithinDeadline(providerId, provider, seededRequest)
        : streamFromProvider(provider, seededRequest),
    );
  }

  private async *streamWithinDeadline(
    providerId: AiProviderId,
    provider: AiProvider,
    request: AiGenerateRequest,
  ): AsyncIterable<AiStreamChunk> {
    const deadline: RequestDeadline = new RequestDeadline(
      providerId,
      this.options.configBridge.getRequestTimeoutMs(),
    );
    try {
      yield* streamFromProvider(provider, { ...request, signal: deadline.signal });
    } catch (error) {
      throw deadline.explainFailure(error);
    } finally {
      deadline.clear();
    }
  }

  private turnsOf(providerId: AiProviderId): CallTurns {
    const known: CallTurns | undefined = this.turnsByProvider.get(providerId);
    if (known !== undefined) {
      return known;
    }

    const turns: CallTurns = new CallTurns(
      () => this.options.configBridge.getProviderCallLimit(providerId).callsTogether ?? Infinity,
    );
    this.turnsByProvider.set(providerId, turns);
    return turns;
  }

  private warnReplacedModels(taskName: AiTaskName): void {
    const { configBridge, onReplacedModel } = this.options;

    for (const { settingKey, model, usedModel } of configBridge.listReplacedModelsOf(taskName)) {
      if (!this.warnedModelSettingKeys.has(settingKey)) {
        this.warnedModelSettingKeys.add(settingKey);
        onReplacedModel?.(
          `${replacedModelMessage(settingKey, model, usedModel)} 다시 고르기: ${chooseModelCommand(settingKey)}`,
        );
      }
    }
  }

  private withSeed(providerId: AiProviderId, request: AiGenerateRequest): AiGenerateRequest {
    const seed: number | undefined = this.options.configBridge.getSeed();
    const isSeedPassed: boolean = seed !== undefined && acceptsSeed(providerId);

    return isSeedPassed ? { ...request, seed } : request;
  }

  private findTaskModelFor(taskName: AiTaskName, providerId: AiProviderId): string | undefined {
    const taskConfig: TaskAiConfigResolved = this.options.configBridge.getTaskAiConfig(taskName);
    const isTaskProvider: boolean = taskConfig.providerId === providerId;
    return isTaskProvider ? taskConfig.model : undefined;
  }

  private async createProvider(
    providerId: AiProviderId,
    modelOverride?: string,
  ): Promise<AiProvider> {
    const {
      secretStore,
      configBridge,
      requireConfiguredProvider: _guard,
      onRiskWarning: _warn,
      onReplacedModel: _warnReplaced,
      ...clients
    } = this.options;

    this.assertHiddenProviderAllowed(providerId);

    return await createRegisteredProvider(providerId, {
      configBridge,
      secretStore,
      clients,
      ...(modelOverride === undefined ? {} : { modelOverride }),
    });
  }

  private assertHiddenProviderAllowed(providerId: AiProviderId): void {
    if (!isHiddenProvider(providerId)) {
      return;
    }

    const { configBridge, onRiskWarning } = this.options;

    if (!configBridge.isHiddenProviderEnabled(providerId)) {
      throw new AiProviderError(
        'provider-not-enabled',
        providerId,
        unknownProviderMessage(providerId),
      );
    }

    if (
      requiresSubscriptionRiskNotice(providerId) &&
      !configBridge.isHiddenProviderRiskAcknowledged(providerId)
    ) {
      throw new AiProviderError(
        'risk-not-acknowledged',
        providerId,
        riskNotAcknowledgedMessage(providerId),
      );
    }

    if (!this.warnedProviderIds.has(providerId)) {
      this.warnedProviderIds.add(providerId);
      onRiskWarning?.(hiddenProviderRunWarning(providerId));
    }
  }

  private async hasCredential(providerId: AiProviderId): Promise<boolean> {
    if (requiresApiKey(providerId)) {
      return await this.options.secretStore.hasApiKey(providerId);
    }

    if (getProviderTransport(providerId) === 'oauth') {
      return (await this.options.secretStore.getOAuthConnection(providerId))?.tokens !== undefined;
    }

    return true;
  }

  private async getProviderStatus(providerId: AiProviderId): Promise<AiProviderStatus> {
    const config: ProviderModelConfig = this.options.configBridge.getProviderConfig(providerId);
    const hasApiKey: boolean = await this.hasCredential(providerId);

    return {
      providerId,
      displayName: getProviderDisplayName(providerId),
      model: config.model,
      hasApiKey,
      isAvailable: true,
    };
  }
}

export function createAiProviderRegistry(options: AiProviderRegistryOptions): AiProviderRegistry {
  return new AiProviderRegistry(options);
}
