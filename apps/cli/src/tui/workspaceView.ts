import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import { ConfigFileError } from '@storyboard/story-settings';
import type { SettingsManager } from '@storyboard/story-app';
import type { WorkspaceStatus } from '@storyboard/story-app';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { AiProviderId } from '@storyboard/story-contracts';
import { STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';

import { createCliContainer, type CliContainer } from '@/container';

export interface TuiHeaderInfo {
  readonly workspaceLabel: string;
  readonly providerLabel: string;
  readonly hint?: string;
}

export interface WorkspaceView {
  readonly header: TuiHeaderInfo;
  readonly lockHolder?: string;
  readonly status?: WorkspaceStatus;
}

interface ProviderReading {
  readonly label: string;
  readonly hint?: string;
}

const silentLogger: IStoryboardLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  show: () => undefined,
};

export function isWorkspace(cwd: string): boolean {
  return existsSync(join(cwd, STORYBOARD_RELATIVE_PATHS.projectJson));
}

export function describeHeader(cwd: string, version: string): TuiHeaderInfo {
  return describeHeaderFromSettings(cwd, createViewContainer(cwd, version).settings);
}

export async function readWorkspaceView(cwd: string, version: string): Promise<WorkspaceView> {
  const container: CliContainer = createViewContainer(cwd, version);

  try {
    return await readWorkspaceViewFrom(cwd, container);
  } finally {
    await container.dispose();
  }
}

async function readWorkspaceViewFrom(cwd: string, container: CliContainer): Promise<WorkspaceView> {
  const header: TuiHeaderInfo = describeHeaderFromSettings(cwd, container.settings);

  if (!isWorkspace(cwd)) {
    return { header };
  }

  const lockHolder: string | undefined = await container.runGate.describeHolder(
    container.workspaceRoot,
  );
  const status: WorkspaceStatus | undefined = await readStatus(container);

  return {
    header,
    ...(lockHolder === undefined ? {} : { lockHolder }),
    ...(status === undefined ? {} : { status }),
  };
}

function createViewContainer(cwd: string, version: string): CliContainer {
  return createCliContainer({
    workspacePath: cwd,
    logger: silentLogger,
    canPrompt: false,
    version,
  });
}

function describeHeaderFromSettings(cwd: string, settings: SettingsManager): TuiHeaderInfo {
  const isWorkspaceFolder: boolean = isWorkspace(cwd);
  const provider: ProviderReading = readProvider(settings);

  return {
    workspaceLabel: isWorkspaceFolder ? basename(cwd) : `${basename(cwd)} (워크스페이스 아님)`,
    providerLabel: provider.label,
    ...(isWorkspaceFolder
      ? {}
      : { hint: '아직 워크스페이스가 아닙니다: init --title "작품 이름"' }),
    ...(provider.hint === undefined ? {} : { hint: provider.hint }),
  };
}

function readProvider(settings: SettingsManager): ProviderReading {
  try {
    if (!settings.isDefaultProviderConfigured()) {
      return {
        label: 'AI 프로바이더 없음',
        hint: '프로바이더가 없습니다: /setup 또는 setup --provider <id>',
      };
    }

    const providerId: AiProviderId = settings.getDefaultProvider();
    const model: string = settings.getProviderConfig(providerId).model ?? '';
    return { label: model.length === 0 ? providerId : `${providerId} · ${model}` };
  } catch (error) {
    if (error instanceof ConfigFileError) {
      return { label: '설정 파일 오류', hint: error.message };
    }
    throw error;
  }
}

async function readStatus(
  container: ReturnType<typeof createCliContainer>,
): Promise<WorkspaceStatus | undefined> {
  try {
    return await container.describeWorkspace();
  } catch {
    return undefined;
  }
}
