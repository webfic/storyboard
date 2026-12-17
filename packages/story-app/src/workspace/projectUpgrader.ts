import { posix } from 'node:path';

import type { IFileSystem } from '@storyboard/story-host';
import { getStoryboardProjectPaths, type StoryboardProjectPaths } from '@storyboard/story-model';
import {
  assertSupportedProjectVersion,
  describeBeatTime,
  ProjectVersionError,
  storyboardProjectVersion,
  upgradableProjectVersion,
  upgradeBeatsFile,
  type StoryUri,
  type UpgradedBeatsFile,
  type UpgradedBeatTime,
} from '@storyboard/story-format';

export interface SceneTimeUpgrade {
  readonly stem: string;
  readonly times: readonly UpgradedBeatTime[];
  readonly hasNewPromptText: boolean;
}

export interface ProjectUpgradePlan {
  readonly from: string;
  readonly to: string;
  readonly scenes: readonly SceneTimeUpgrade[];
}

export type ProjectUpgradeReading =
  | { readonly kind: 'current'; readonly version: string }
  | { readonly kind: 'planned'; readonly plan: ProjectUpgradePlan }
  | { readonly kind: 'refused'; readonly message: string };

interface PlannedFile {
  readonly uri: StoryUri;
  readonly text: string;
}

interface SceneUpgradeFile extends PlannedFile {
  readonly upgrade: SceneTimeUpgrade;
}

type FileReading =
  | { readonly kind: 'current'; readonly version: string }
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'planned'; readonly project: PlannedFile; readonly scenes: readonly SceneUpgradeFile[] };

const sceneFolderSuffix: string = '.card';
const beatsFileName: string = 'beats.yaml';
const upgradableVersionLine: RegExp = /("version"\s*:\s*")2\.0\.0(")/;

export class ProjectUpgrader {
  public constructor(private readonly fileSystem: IFileSystem) {}

  public async plan(workspaceRoot: StoryUri): Promise<ProjectUpgradeReading> {
    const reading: FileReading = await this.read(workspaceRoot);
    return reading.kind === 'planned'
      ? {
          kind: 'planned',
          plan: {
            from: upgradableProjectVersion,
            to: storyboardProjectVersion,
            scenes: reading.scenes.map(({ upgrade }) => upgrade),
          },
        }
      : reading;
  }

  public async apply(workspaceRoot: StoryUri): Promise<ProjectUpgradeReading> {
    const reading: FileReading = await this.read(workspaceRoot);
    if (reading.kind !== 'planned') {
      return reading;
    }

    for (const file of [...reading.scenes, reading.project]) {
      await this.fileSystem.writeFile(file.uri, new TextEncoder().encode(file.text));
    }

    return { kind: 'current', version: storyboardProjectVersion };
  }

  private async read(workspaceRoot: StoryUri): Promise<FileReading> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const projectText: string = await this.readText(paths.projectJson);
    try {
      assertSupportedProjectVersion(JSON.parse(projectText));
      return { kind: 'current', version: storyboardProjectVersion };
    } catch (error) {
      const isUpgradable: boolean = error instanceof ProjectVersionError && error.code === 'needs-upgrade';
      if (!isUpgradable) {
        return { kind: 'refused', message: error instanceof Error ? error.message : String(error) };
      }
    }

    return await this.readUpgradable(paths, projectText);
  }

  private async readUpgradable(paths: StoryboardProjectPaths, projectText: string): Promise<FileReading> {
    try {
      return {
        kind: 'planned',
        project: {
          uri: paths.projectJson,
          text: projectText.replace(upgradableVersionLine, `$1${storyboardProjectVersion}$2`),
        },
        scenes: await this.readScenes(paths.sceneDirectory),
      };
    } catch (error) {
      return {
        kind: 'refused',
        message: `읽지 못한 파일이 있어 아무것도 바꾸지 않습니다. ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  private async readScenes(sceneDirectory: StoryUri): Promise<readonly SceneUpgradeFile[]> {
    if (!(await this.fileSystem.exists(sceneDirectory))) {
      return [];
    }

    const folders: string[] = (await this.fileSystem.readDirectory(sceneDirectory))
      .flatMap(([name, { type }]) =>
        type === 'directory' && name.endsWith(sceneFolderSuffix) ? [name] : [],
      )
      .sort();
    const files: SceneUpgradeFile[] = [];
    for (const folder of folders) {
      const uri: StoryUri = sceneDirectory.with({
        path: posix.join(sceneDirectory.path, folder, beatsFileName),
      });
      if (!(await this.fileSystem.exists(uri))) {
        continue;
      }

      const upgraded: UpgradedBeatsFile = upgradeBeatsFile(
        await this.readText(uri),
        posix.join('scene', folder, beatsFileName),
      );
      if (upgraded.times.length > 0) {
        files.push({
          uri,
          text: upgraded.text,
          upgrade: {
            stem: folder.slice(0, -sceneFolderSuffix.length),
            times: upgraded.times,
            hasNewPromptText: upgraded.times.some(({ before, after }) => describeBeatTime(after) !== before),
          },
        });
      }
    }

    return files;
  }

  private async readText(uri: StoryUri): Promise<string> {
    return new TextDecoder().decode(await this.fileSystem.readFile(uri));
  }
}
