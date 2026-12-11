import type { StoryboardRpcHandlers } from '@/presentation/messaging/bridge';
import type {
  StoryboardResponsePayload,
  AiTaskName,
  AiProviderStatus,
  AiProviderId,
  ProviderModelOptions,
  ConfigValueOrigin,
  SettingsConfigFiles,
} from '@storyboard/story-model';
import {
  aiProviderIds,
  aiTaskCatalog,
  aiTaskNames,
  storyboardModelCatalog,
  storyboardSettingCatalog,
} from '@storyboard/story-model';
import type { AiGateway } from '@storyboard/story-ai';
import type { ProviderModelConfig, TaskAiConfigOverride } from '@storyboard/story-settings';
import type { SettingsManager } from '@storyboard/story-app';

export interface SettingsRpcHandlersDependencies {
  readonly settings: SettingsManager;
  readonly aiGateway: AiGateway;
  readonly configFiles: () => SettingsConfigFiles;
}

export class SettingsRpc {
  public constructor(private readonly deps: SettingsRpcHandlersDependencies) {}

  public readSnapshot(): Promise<StoryboardResponsePayload<'settings.read'>> {
    return this.buildSettingsReadSnapshot();
  }

  public handlers(): StoryboardRpcHandlers {
    const { settings } = this.deps;
    const savedTo = (key: string): StoryboardResponsePayload<'settings.updateDefaultProvider'> =>
      this.describeSaveTarget(key);

    return {
      'settings.read': async (): Promise<StoryboardResponsePayload<'settings.read'>> =>
        this.buildSettingsReadSnapshot(),

      'settings.updateDefaultProvider': async (
        payload,
      ): Promise<StoryboardResponsePayload<'settings.updateDefaultProvider'>> => {
        await settings.setDefaultProvider(payload.providerId);
        return savedTo('ai.provider.default');
      },

      'settings.updateProviderModel': async (
        payload,
      ): Promise<StoryboardResponsePayload<'settings.updateProviderModel'>> => {
        await settings.setProviderModel(payload.providerId, payload.model);
        return savedTo(`providers.${payload.providerId}.model`);
      },

      'settings.updateProviderBaseUrl': async (
        payload,
      ): Promise<StoryboardResponsePayload<'settings.updateProviderBaseUrl'>> => {
        await settings.setProviderBaseUrl(payload.baseUrl);
        return savedTo('providers.ollama.baseUrl');
      },

      'settings.updateTaskAiConfig': async (
        payload,
      ): Promise<StoryboardResponsePayload<'settings.updateTaskAiConfig'>> => {
        await settings.setTaskAiConfig(payload.taskName, {
          providerId: payload.providerId,
          model: payload.model,
        });
        return savedTo('tasks');
      },

      'settings.updateSettingValue': async (
        payload,
      ): Promise<StoryboardResponsePayload<'settings.updateSettingValue'>> => {
        await settings.setSettingValue(payload.key, payload.value);
        return savedTo(payload.key);
      },

      'secrets.writeApiKey': async (
        payload,
      ): Promise<StoryboardResponsePayload<'secrets.writeApiKey'>> => {
        await settings.setApiKey(payload.providerId, payload.apiKey);
        return { hasApiKey: true };
      },

      'secrets.deleteApiKey': async (
        payload,
      ): Promise<StoryboardResponsePayload<'secrets.deleteApiKey'>> => {
        await settings.deleteApiKey(payload.providerId);
        return { hasApiKey: false };
      },
    };
  }

  private describeSaveTarget(
    key: string,
  ): StoryboardResponsePayload<'settings.updateDefaultProvider'> {
    const origin: ConfigValueOrigin = this.deps.settings.getValueOrigin(key);
    const files: SettingsConfigFiles = this.deps.configFiles();
    const file: string | undefined = origin === 'workspace' ? files.workspace : files.user;

    return { origin, ...(file === undefined ? {} : { file }) };
  }

  private async buildSettingsReadSnapshot(): Promise<StoryboardResponsePayload<'settings.read'>> {
    const { settings, aiGateway } = this.deps;
    const providers: AiProviderStatus[] = await aiGateway.listProviders();
    const defaultProvider: AiProviderId = settings.getDefaultProvider();

    const providerConfigs: StoryboardResponsePayload<'settings.read'>['providerConfigs'] =
      this.buildProviderConfigsPayload();
    const taskAssignments: StoryboardResponsePayload<'settings.read'>['taskAssignments'] =
      this.buildTaskAssignmentsPayload();

    const modelCatalog: StoryboardResponsePayload<'settings.read'>['modelCatalog'] =
      Object.fromEntries(
        aiProviderIds.map((id) => [id, [...storyboardModelCatalog[id]]]),
      ) as StoryboardResponsePayload<'settings.read'>['modelCatalog'];

    return {
      defaultProvider,
      isDefaultProviderConfigured: settings.isDefaultProviderConfigured(),
      providers,
      providerConfigs,
      taskAssignments,
      modelCatalog,
      taskCatalog: aiTaskCatalog.map((task) => ({
        name: task.name,
        label: task.label,
      })),
      origins: Object.fromEntries(
        originTrackedKeys.map((key) => [key, settings.getValueOrigin(key)]),
      ),
      configFiles: this.deps.configFiles(),
      settingCatalog: storyboardSettingCatalog.map((entry) => ({ ...entry })),
      settingValues: Object.fromEntries(
        storyboardSettingCatalog.map((entry) => [entry.key, settings.getSettingValue(entry.key)]),
      ),
    };
  }

  private buildProviderConfigsPayload(): StoryboardResponsePayload<'settings.read'>['providerConfigs'] {
    const providerConfigs: StoryboardResponsePayload<'settings.read'>['providerConfigs'] =
      {} as StoryboardResponsePayload<'settings.read'>['providerConfigs'];

    for (const id of aiProviderIds) {
      const runtime: ProviderModelConfig = this.deps.settings.getProviderConfig(id);
      const catalog: ProviderModelOptions = storyboardModelCatalog[id];
      const model: string = resolveConfiguredModel(runtime.model, catalog[0].id);

      if (id === 'ollama') {
        const baseUrl: string | undefined = runtime.baseUrl?.trim();
        providerConfigs[id] =
          baseUrl !== undefined && baseUrl.length > 0 ? { model, baseUrl } : { model };
      } else {
        providerConfigs[id] = { model };
      }
    }

    return providerConfigs;
  }

  private buildTaskAssignmentsPayload(): StoryboardResponsePayload<'settings.read'>['taskAssignments'] {
    return Object.fromEntries(
      aiTaskNames.map((taskName: AiTaskName) => {
        const override: TaskAiConfigOverride | null =
          this.deps.settings.getTaskAiConfigOverride(taskName);
        const entry: StoryboardResponsePayload<'settings.read'>['taskAssignments'][AiTaskName] =
          override === null
            ? { providerId: null, model: null }
            : { providerId: override.providerId, model: override.model };

        return [taskName, entry];
      }),
    ) as StoryboardResponsePayload<'settings.read'>['taskAssignments'];
  }
}

const originTrackedKeys: string[] = [
  'ai.provider.default',
  'tasks',
  'providers.ollama.baseUrl',
  ...aiProviderIds.map((id) => `providers.${id}.model`),
  ...storyboardSettingCatalog.map((entry) => entry.key),
];

function resolveConfiguredModel(configured: string | undefined, fallbackId: string): string {
  const trimmed: string | undefined = configured?.trim();

  if (trimmed !== undefined && trimmed.length > 0) {
    return trimmed;
  }

  return fallbackId;
}
