import type {
  AiProviderId,
  AiTaskName,
  ConfigValueOrigin,
  DisposableHandle,
  ModelProfile,
} from '@storyboard/story-contracts';

import type {
  CliProviderConfig,
  ConfigBridge,
  OAuthConnection,
  ProviderCallLimit,
  ProviderModelConfig,
  ReplacedModelSetting,
  SecretStore,
  TaskAiConfigOverride,
} from '@storyboard/story-settings';

export interface SettingsManagerDependencies {
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
}

export interface TaskAiConfigUpdate {
  readonly providerId: AiProviderId | null;
  readonly model: string | null;
}

export class SettingsManager {
  public constructor(private readonly dependencies: SettingsManagerDependencies) {}

  public get reader(): ConfigBridge {
    return this.dependencies.configBridge;
  }

  public setApiKey(providerId: AiProviderId, apiKey: string): Promise<void> {
    return this.dependencies.secretStore.setApiKey(providerId, apiKey);
  }

  public deleteApiKey(providerId: AiProviderId): Promise<void> {
    return this.dependencies.secretStore.deleteApiKey(providerId);
  }

  public hasApiKey(providerId: AiProviderId): Promise<boolean> {
    return this.dependencies.secretStore.hasApiKey(providerId);
  }

  public getOAuthConnection(providerId: AiProviderId): Promise<OAuthConnection | undefined> {
    return this.dependencies.secretStore.getOAuthConnection(providerId);
  }

  public onDidChangeApiKey(providerId: AiProviderId, listener: () => void): DisposableHandle {
    return this.dependencies.secretStore.onDidChangeApiKey(providerId, listener);
  }

  public getDefaultProvider(): AiProviderId {
    return this.dependencies.configBridge.getDefaultProvider();
  }

  public isDefaultProviderConfigured(): boolean {
    return this.dependencies.configBridge.isDefaultProviderConfigured();
  }

  public setDefaultProvider(providerId: AiProviderId): Promise<void> {
    return this.dependencies.configBridge.setDefaultProvider(providerId);
  }

  public getProviderConfig(providerId: AiProviderId): ProviderModelConfig {
    return this.dependencies.configBridge.getProviderConfig(providerId);
  }

  public setProviderModel(providerId: AiProviderId, model: string): Promise<void> {
    return this.dependencies.configBridge.setProviderModel(providerId, model);
  }

  public setProviderContextTokens(contextTokens: number): Promise<void> {
    return this.dependencies.configBridge.setProviderContextTokens(contextTokens);
  }

  public setProviderBaseUrl(baseUrl: string): Promise<void> {
    return this.dependencies.configBridge.setProviderBaseUrl(baseUrl);
  }

  public getModelProfile(): ModelProfile | undefined {
    return this.dependencies.configBridge.getModelProfile();
  }

  public getModelProfileDefault(key: string): number | undefined {
    return this.dependencies.configBridge.getModelProfileDefault(key);
  }

  public getTaskProviderOverride(taskName: AiTaskName): AiProviderId | null {
    return this.dependencies.configBridge.getTaskProviderOverride(taskName);
  }

  public getTaskAiConfigOverride(taskName: AiTaskName): TaskAiConfigOverride | null {
    return this.dependencies.configBridge.getTaskAiConfigOverride(taskName);
  }

  public listReplacedModels(): ReplacedModelSetting[] {
    return this.dependencies.configBridge.listReplacedModels();
  }

  public setTaskAiConfig(taskName: AiTaskName, config: TaskAiConfigUpdate): Promise<void> {
    return this.dependencies.configBridge.setTaskAiConfig(taskName, config);
  }

  public clearTaskAiConfig(taskName: AiTaskName): Promise<void> {
    return this.dependencies.configBridge.clearTaskAiConfig(taskName);
  }

  public getSettingValue(key: string): boolean | number | string {
    return this.dependencies.configBridge.getSettingValue(key);
  }

  public setSettingValue(key: string, value: boolean | number | string): Promise<void> {
    return this.dependencies.configBridge.setSettingValue(key, value);
  }

  public getConfiguredValue(section: string): unknown {
    return this.dependencies.configBridge.getConfiguredValue(section);
  }

  public clearValue(section: string): Promise<void> {
    return this.dependencies.configBridge.clearValue(section);
  }

  public getValueOrigin(section: string): ConfigValueOrigin {
    return this.dependencies.configBridge.getValueOrigin(section);
  }

  public isGrammarRealtimeEnabled(): boolean {
    return this.dependencies.configBridge.isGrammarRealtimeEnabled();
  }

  public isSlopRealtimeEnabled(): boolean {
    return this.dependencies.configBridge.isSlopRealtimeEnabled();
  }

  public isHiddenProviderEnabled(providerId: AiProviderId): boolean {
    return this.dependencies.configBridge.isHiddenProviderEnabled(providerId);
  }

  public isHiddenProviderRiskAcknowledged(providerId: AiProviderId): boolean {
    return this.dependencies.configBridge.isHiddenProviderRiskAcknowledged(providerId);
  }

  public getEnabledHiddenProviderIds(): AiProviderId[] {
    return this.dependencies.configBridge.getEnabledHiddenProviderIds();
  }

  public enableHiddenProvider(providerId: AiProviderId): Promise<void> {
    return this.dependencies.configBridge.enableHiddenProvider(providerId);
  }

  public disableHiddenProvider(providerId: AiProviderId): Promise<readonly string[]> {
    return this.dependencies.configBridge.disableHiddenProvider(providerId);
  }

  public acknowledgeHiddenProviderRisk(providerId: AiProviderId): Promise<void> {
    return this.dependencies.configBridge.acknowledgeHiddenProviderRisk(providerId);
  }

  public setCliProviderConfig(providerId: AiProviderId, config: CliProviderConfig): Promise<void> {
    return this.dependencies.configBridge.setCliProviderConfig(providerId, config);
  }

  public getProviderCallLimit(providerId: AiProviderId): ProviderCallLimit {
    return this.dependencies.configBridge.getProviderCallLimit(providerId);
  }

  public needsCallsAcknowledgement(providerId: AiProviderId, callsTogether: number): boolean {
    return this.dependencies.configBridge.needsCallsAcknowledgement(providerId, callsTogether);
  }

  public setProviderCallsTogether(providerId: AiProviderId, callsTogether: number): Promise<void> {
    return this.dependencies.configBridge.setProviderCallsTogether(providerId, callsTogether);
  }

  public acknowledgeProviderCallsTogether(
    providerId: AiProviderId,
    callsTogether: number,
  ): Promise<void> {
    return this.dependencies.configBridge.acknowledgeProviderCallsTogether(
      providerId,
      callsTogether,
    );
  }

  public clearProviderCallsTogether(providerId: AiProviderId): Promise<void> {
    return this.dependencies.configBridge.clearProviderCallsTogether(providerId);
  }

  public onDidChange(listener: () => void): DisposableHandle {
    return this.dependencies.configBridge.onDidChange(listener);
  }
}
