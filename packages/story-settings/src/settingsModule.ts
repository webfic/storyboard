import { SettingsManager } from '#settings/settingsManager';
import type { ConfigBridge } from '#settings/stores/ConfigBridge';
import type { SecretStore } from '#settings/stores/SecretStore';

export interface SettingsModuleDependencies {
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
}

export function buildSettingsModule(dependencies: SettingsModuleDependencies): SettingsManager {
  return new SettingsManager({
    configBridge: dependencies.configBridge,
    secretStore: dependencies.secretStore,
  });
}
