import { ProjectRepository } from '#engine/persistence/repositories/projectRepository';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';
import {
  getStoryboardProjectPaths,
  type NarratorCard,
  type ProjectSetting,
  type StoryboardProject,
  type StoryboardProjectPaths,
  type StoryUri,
} from '@storyboard/story-model';

import { WorkspaceInitializer } from '#engine/persistence/workspaceInitializer';
import { runUseCase, type IUseCase, type UseCaseFailure } from '#engine/application/useCase';

export interface UpdateProjectContractRequest {
  readonly workspaceRoot: StoryUri;
  readonly setting: Partial<ProjectSetting>;
  readonly narratorCards?: readonly NarratorCard[];
}

export type UpdateProjectContractResult =
  | {
      readonly ok: true;
      readonly kind: 'updated';
      readonly setting: ProjectSetting;
      readonly createdNarrators: readonly string[];
    }
  | UseCaseFailure;

export function mergeProjectSetting(
  current: ProjectSetting | undefined,
  patch: Partial<ProjectSetting>,
): ProjectSetting {
  return {
    tags: [],
    prohibitions: [],
    styleConstraints: [],
    qualityCriteria: [],
    ...(current ?? {}),
    ...patch,
  };
}

export interface UpdateProjectContractUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
}

export class UpdateProjectContractUseCase implements IUseCase<
  UpdateProjectContractRequest,
  UpdateProjectContractResult
> {
  public constructor(private readonly dependencies: UpdateProjectContractUseCaseDependencies) {}

  public async execute(
    request: UpdateProjectContractRequest,
  ): Promise<UpdateProjectContractResult> {
    return await runUseCase<UpdateProjectContractResult>(
      this.dependencies.logger,
      'Update project contract failed',
      async () => {
        const { fileSystem } = this.dependencies;
        const paths: StoryboardProjectPaths = getStoryboardProjectPaths(request.workspaceRoot);
        const project: StoryboardProject = await new ProjectRepository(fileSystem).read(
          paths.projectJson,
        );
        const setting: ProjectSetting = mergeProjectSetting(project.setting, request.setting);

        await new ProjectRepository(fileSystem).write(paths.projectJson, { ...project, setting });
        const createdNarrators: string[] = await new WorkspaceInitializer(
          fileSystem,
          this.dependencies.cards,
        ).writeNarratorCardsIfMissing(paths, request.narratorCards ?? []);

        return { ok: true, kind: 'updated', setting, createdNarrators };
      },
    );
  }
}
