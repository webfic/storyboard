import {
  hiddenProviderEnabledKey,
  hiddenProviderIds,
  type AiProviderId,
} from '@storyboard/story-contracts';

import { validateConfigSettings, type ConfigKeyWarning } from '#settings/rules/configSchema';
import type {
  ConfigurationInspection,
  StoryboardConfigurationLike,
} from '#settings/stores/ConfigBridge';
import { ConfigFileError } from '#settings/stores/configFileError';

interface ConfigurationTargets {
  readonly user: 1;
  readonly workspace: 2;
}

export const configurationTargets: ConfigurationTargets = { user: 1, workspace: 2 };

export type ConfigurationTarget = ConfigurationTargets[keyof ConfigurationTargets];

export interface IConfigFileAccess {
  readText(file: string): string | undefined;
  writeText(file: string, text: string): void;
  versionOf(file: string): string;
}

export interface FileConfigurationOptions {
  readonly userConfigFile: string;
  readonly workspaceConfigFile?: string;
  readonly overrides?: Readonly<Record<string, unknown>>;
  readonly onInvalidFile?: (error: ConfigFileError) => void;
  readonly onUnknownKey?: (warning: ConfigKeyWarning) => void;
}

export interface FileConfiguration extends StoryboardConfigurationLike {
  readonly inspect: NonNullable<StoryboardConfigurationLike['inspect']>;
  readonly update: NonNullable<StoryboardConfigurationLike['update']>;
  readonly targetFile: (target: ConfigurationTarget) => string | undefined;
}

interface CachedFile {
  readonly key: string;
  readonly value: Record<string, unknown>;
}

interface EnabledHiddenProviders {
  readonly key: string;
  readonly ids: AiProviderId[];
}

export function parseConfigText(file: string, raw: string | undefined): Record<string, unknown> {
  if (raw === undefined) {
    return {};
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ConfigFileError('invalid-json', file, `설정 파일이 올바른 JSON이 아닙니다: ${file}`, error);
  }

  if (!isPlainObject(parsed)) {
    throw new ConfigFileError('not-an-object', file, `설정 파일의 최상위는 객체여야 합니다: ${file}`);
  }

  return parsed;
}

export function readEnabledHiddenProviderIds(access: IConfigFileAccess, userConfigFile: string): AiProviderId[] {
  let userSettings: Record<string, unknown>;

  try {
    userSettings = parseConfigText(userConfigFile, access.readText(userConfigFile));
  } catch {
    return [];
  }

  return hiddenProviderIds.filter(
    (providerId) => lookup(userSettings, hiddenProviderEnabledKey(providerId)) === true,
  );
}

function lookup(settings: Record<string, unknown>, section: string): unknown {
  if (section in settings) {
    return settings[section];
  }

  let current: unknown = settings;
  for (const part of section.split('.')) {
    if (!isPlainObject(current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function mergeDeep(
  base: Record<string, unknown>,
  overlay: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };

  for (const [key, value] of Object.entries(overlay)) {
    const existing: unknown = merged[key];
    merged[key] =
      isPlainObject(existing) && isPlainObject(value) ? mergeDeep(existing, value) : value;
  }

  return merged;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assignNested(settings: Record<string, unknown>, section: string, value: unknown): void {
  delete settings[section];

  const parts: string[] = section.split('.');
  const leaf: string = parts.pop() as string;
  const ancestors: Record<string, unknown>[] = [settings];
  let current: Record<string, unknown> = settings;

  for (const part of parts) {
    const next: unknown = current[part];

    if (!isPlainObject(next)) {
      if (value === undefined) {
        return;
      }

      current[part] = {};
    }

    current = current[part] as Record<string, unknown>;
    ancestors.push(current);
  }

  if (value !== undefined) {
    current[leaf] = value;
    return;
  }

  delete current[leaf];

  for (let depth: number = parts.length; depth > 0; depth -= 1) {
    const parent: Record<string, unknown> = ancestors[depth - 1] as Record<string, unknown>;
    const child: Record<string, unknown> = ancestors[depth] as Record<string, unknown>;

    if (Object.keys(child).length > 0) {
      break;
    }

    delete parent[parts[depth - 1] as string];
  }
}

function layOverridesOverEveryNotation(
  settings: Record<string, unknown>,
  overrides: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const hasNoOverride: boolean = Object.keys(overrides).length === 0;
  if (hasNoOverride) {
    return settings;
  }

  const nested: Record<string, unknown> = structuredClone(settings);
  for (const [section, value] of Object.entries(overrides)) {
    assignNested(nested, section, structuredClone(value));
  }

  return { ...nested, ...overrides };
}

export class LayeredConfiguration implements FileConfiguration {
  private readonly overrides: Readonly<Record<string, unknown>>;
  private readonly cache: Map<string, CachedFile> = new Map<string, CachedFile>();
  private enabledHiddenProviders: EnabledHiddenProviders | undefined;

  public constructor(
    private readonly options: FileConfigurationOptions,
    private readonly access: IConfigFileAccess,
  ) {
    this.overrides = options.overrides ?? {};
  }

  public readonly get = <T>(section: string, defaultValue: T): T => {
    const value: unknown = lookup(this.merged(), section);
    return value === undefined ? defaultValue : (value as T);
  };

  public readonly inspect = <T>(section: string): ConfigurationInspection<T> => ({
    globalValue: lookup(this.read(this.options.userConfigFile), section) as T | undefined,
    workspaceValue: lookup(this.read(this.options.workspaceConfigFile), section) as T | undefined,
  });

  public readonly update = async <T>(
    section: string,
    value: T,
    target: number = configurationTargets.user,
  ): Promise<void> => {
    const file: string | undefined = this.targetFile(target as ConfigurationTarget);

    if (file === undefined) {
      throw new ConfigFileError(
        'write-failed',
        this.options.userConfigFile,
        '워크스페이스 설정 파일이 없어 이 작품에만 저장할 수 없습니다.',
      );
    }

    const settings: Record<string, unknown> = structuredClone(
      parseConfigText(file, this.access.readText(file)),
    );
    assignNested(settings, section, value);
    this.access.writeText(file, `${JSON.stringify(settings, null, 2)}\n`);
    this.cache.delete(file);
  };

  public readonly targetFile = (target: ConfigurationTarget): string | undefined => {
    return target === configurationTargets.workspace
      ? this.options.workspaceConfigFile
      : this.options.userConfigFile;
  };

  private enabledHiddenProviderIds(): AiProviderId[] {
    const key: string = this.access.versionOf(this.options.userConfigFile);

    if (this.enabledHiddenProviders?.key === key) {
      return this.enabledHiddenProviders.ids;
    }

    const ids: AiProviderId[] = readEnabledHiddenProviderIds(this.access, this.options.userConfigFile);
    this.enabledHiddenProviders = { key, ids };
    return ids;
  }

  private read(file: string | undefined): Record<string, unknown> {
    if (file === undefined) {
      return {};
    }

    const enabledHiddenIds: AiProviderId[] = this.enabledHiddenProviderIds();
    const key: string = `${this.access.versionOf(file)}:${enabledHiddenIds.join(',')}`;
    const cached: CachedFile | undefined = this.cache.get(file);

    if (cached && cached.key === key) {
      return cached.value;
    }

    const value: Record<string, unknown> = this.loadValidatedFile(file, enabledHiddenIds);
    this.cache.set(file, { key, value });
    return value;
  }

  private loadValidatedFile(
    file: string,
    enabledHiddenIds: readonly AiProviderId[],
  ): Record<string, unknown> {
    try {
      const value: Record<string, unknown> = parseConfigText(file, this.access.readText(file));
      for (const warning of validateConfigSettings(file, value, enabledHiddenIds)) {
        this.options.onUnknownKey?.(warning);
      }
      return value;
    } catch (error) {
      if (!this.options.onInvalidFile || !(error instanceof ConfigFileError)) {
        throw error;
      }

      this.options.onInvalidFile(error);
      return {};
    }
  }

  private merged(): Record<string, unknown> {
    return layOverridesOverEveryNotation(
      mergeDeep(this.read(this.options.userConfigFile), this.read(this.options.workspaceConfigFile)),
      this.overrides,
    );
  }
}
