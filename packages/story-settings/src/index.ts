export {
  SettingsManager,
  type SettingsManagerDependencies,
  type TaskAiConfigUpdate,
} from '#settings/settingsManager';
export { buildSettingsModule, type SettingsModuleDependencies } from '#settings/settingsModule';
export {
  type ConfigurationTarget,
  type FileConfiguration,
  configurationTargets,
  createFileConfiguration,
  readEnabledHiddenProviderIds,
} from '#settings/stores/fileConfiguration';
export {
  type StoryboardHomePaths,
  resolveStoryboardHomePaths,
  resolveWorkspaceConfigFile,
} from '#settings/rules/home';
export { ConfigFileError } from '#settings/stores/configFileError';
export { type ConfigKeyWarning, validateConfigSettings } from '#settings/rules/configSchema';
export {
  type OAuthConnection,
  type OAuthRegistration,
  type OAuthTokens,
  SecretStore,
  type StoryboardSecretStorageChangeEvent,
  type StoryboardSecretStorageLike,
  createApiKeySecretKey,
} from '#settings/stores/SecretStore';
export {
  type CliProviderConfig,
  ConfigBridge,
  type ConfigBridgeDependencies,
  type ConfigurationInspection,
  type ProviderModelConfig,
  type StoryboardConfigurationChangeEventLike,
  type StoryboardConfigurationLike,
  type TaskAiConfigOverride,
  type TaskAiConfigResolved,
} from '#settings/stores/ConfigBridge';
export { createFileSecretStorage } from '#settings/stores/fileSecretStorage';
export { watchFiles } from '#settings/stores/fileWatch';
