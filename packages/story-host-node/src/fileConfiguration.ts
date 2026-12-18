import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  type Stats,
} from 'node:fs';
import { dirname } from 'node:path';

import type { AiProviderId } from '@storyboard/story-contracts';
import {
  ConfigFileError,
  LayeredConfiguration,
  readEnabledHiddenProviderIds as readEnabledHiddenProviderIdsThrough,
  type FileConfiguration,
  type FileConfigurationOptions,
  type IConfigFileAccess,
} from '@storyboard/story-settings';

const missingFileVersion: string = 'missing';

export class NodeConfigFileAccess implements IConfigFileAccess {
  public readText(file: string): string | undefined {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      return undefined;
    }
  }

  public writeText(file: string, text: string): void {
    const temporary: string = `${file}.tmp-${process.pid.toString(36)}`;

    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temporary, text);
      renameSync(temporary, file);
    } catch (error) {
      rmSync(temporary, { force: true });
      throw new ConfigFileError('write-failed', file, `설정 파일을 쓸 수 없습니다: ${file}`, error);
    }
  }

  public versionOf(file: string): string {
    try {
      const stats: Stats = statSync(file);
      return `${stats.mtimeMs}:${stats.size}`;
    } catch {
      return missingFileVersion;
    }
  }
}

export function readEnabledHiddenProviderIds(userConfigFile: string): AiProviderId[] {
  return readEnabledHiddenProviderIdsThrough(new NodeConfigFileAccess(), userConfigFile);
}

export function createFileConfiguration(options: FileConfigurationOptions): FileConfiguration {
  return new LayeredConfiguration(options, new NodeConfigFileAccess());
}
