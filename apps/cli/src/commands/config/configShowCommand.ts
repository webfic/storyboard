import type { ICommandHandler } from '@/commands/commandHandler';
import type { CommandContext, CommandOutcome } from '@/commands/outcome';
import { type CommandSpec, providerKeys } from '@/commands/catalog';
import { ConfigEditor } from '@/commands/config/configEditor';
import {
  ProviderCallsSetting,
  providerCallsKeyPattern,
} from '@/commands/config/providerCallsSetting';
import { availableProviderIds } from '@/adapters/availableProviders';
import type { ProviderModelConfig, TaskAiConfigOverride } from '@storyboard/story-settings';
import {
  aiTaskNames,
  providerCallsTogetherKey,
  storyboardSettingCatalog,
  type AiProviderId,
} from '@storyboard/story-contracts';
import { success } from '@/commands/outcomes';
import type { CliContainer } from '@/container';
import { padEndToWidth } from '@/terminal/width';

interface ConfigRow {
  readonly key: string;
  readonly value: unknown;
  readonly origin: string;
  readonly note?: string;
}

export class ConfigShowCommand implements ICommandHandler {
  public readonly spec: CommandSpec = {
    verb: 'config show',
    group: '시작하기',
    usage: 'config show',
    summary: '적용 중인 설정과 출처(공통/이 작품/기본값)를 보여 줍니다',
    needsWorkspace: false,
  };

  public async execute({ container }: CommandContext): Promise<CommandOutcome> {
    const editor: ConfigEditor = new ConfigEditor(container);
    const rows: ConfigRow[] = [
      this.describeDefaultProviderRow(container, editor),
      ...this.describeProviderRows(container, editor),
      ...this.describeTaskRows(container, editor),
      ...this.describeSettingRows(container, editor),
    ];

    const width: number = Math.max(...rows.map((row) => row.key.length));
    const lines: string[] = rows.map((row) => {
      const emptyValue: string = providerCallsKeyPattern.test(row.key) ? '제한 없음' : '(없음)';
      const origin: string = row.note === undefined ? row.origin : `${row.origin} (${row.note})`;
      const value: string = padEndToWidth(String(row.value ?? emptyValue), 24);
      return `${row.key.padEnd(width)}  ${value}  ${origin}`;
    });
    const files: string[] = [
      `공통 설정: ${container.homePaths.configFile}`,
      ...(container.workspaceConfigFile ? [`이 작품 설정: ${container.workspaceConfigFile}`] : []),
    ];

    return success([...files, '', ...lines].join('\n'), { rows, files });
  }

  private describeDefaultProviderRow(container: CliContainer, editor: ConfigEditor): ConfigRow {
    const { settings } = container;

    return {
      key: 'ai.provider.default',
      value: settings.isDefaultProviderConfigured() ? settings.getDefaultProvider() : null,
      origin: editor.describeOrigin('ai.provider.default'),
    };
  }

  private describeProviderRows(container: CliContainer, editor: ConfigEditor): ConfigRow[] {
    const rows: ConfigRow[] = [];

    for (const providerId of availableProviderIds()) {
      const runtime: ProviderModelConfig = container.settings.getProviderConfig(providerId);
      for (const key of providerKeys) {
        if (key === 'callsTogether') {
          const hasModel: boolean = runtime.model !== undefined;
          rows.push(...(hasModel ? [this.describeProviderCallsRow(container, providerId)] : []));
          continue;
        }

        const value: string | number | undefined = runtime[key];
        if (value !== undefined) {
          const settingKey: string = `providers.${providerId}.${key}`;
          rows.push({ key: settingKey, value, origin: editor.describeOrigin(settingKey) });
        }
      }
    }

    return rows;
  }

  private describeProviderCallsRow(container: CliContainer, providerId: AiProviderId): ConfigRow {
    const setting: ProviderCallsSetting = new ProviderCallsSetting(container, providerId);
    const note: string | undefined = setting.describeUnusedValue();

    return {
      key: providerCallsTogetherKey(providerId),
      value: container.settings.getProviderCallLimit(providerId).callsTogether ?? null,
      origin: setting.describeOrigin(),
      ...(note === undefined ? {} : { note }),
    };
  }

  private describeTaskRows(container: CliContainer, editor: ConfigEditor): ConfigRow[] {
    const rows: ConfigRow[] = [];

    for (const taskName of aiTaskNames) {
      const route: TaskAiConfigOverride | null =
        container.settings.getTaskAiConfigOverride(taskName);
      if (route === null) {
        continue;
      }

      const routeValues: Readonly<Record<string, string | null>> = {
        provider: route.providerId,
        model: route.model,
      };
      for (const [field, value] of Object.entries(routeValues)) {
        if (value !== null) {
          const settingKey: string = `tasks.${taskName}.${field}`;
          rows.push({ key: settingKey, value, origin: editor.describeOrigin(settingKey) });
        }
      }
    }

    return rows;
  }

  private describeSettingRows(container: CliContainer, editor: ConfigEditor): ConfigRow[] {
    return storyboardSettingCatalog.map((definition) => ({
      key: definition.key,
      value: container.settings.getSettingValue(definition.key),
      origin: editor.describeOrigin(definition.key),
    }));
  }
}
