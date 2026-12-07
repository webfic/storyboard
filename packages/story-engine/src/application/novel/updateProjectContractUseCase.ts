import type {
  CreateNarratorCardResult,
  INarratorCardRepository,
} from '#engine/application/cards/narratorCardRepository';
import type { IProjectRepository } from '#engine/application/drafts/draftRepositories';
import type { IStoryboardLogger } from '#engine/ports/logger';
import {
  getStoryboardProjectPaths,
  type NarratorCard,
  type ProjectSetting,
  type StoryboardProject,
  type StoryboardProjectPaths,
  type StoryUri,
} from '@storyboard/story-model';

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
  readonly project: IProjectRepository;
  readonly narratorCards: INarratorCardRepository;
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
        const { project: projectRepository } = this.dependencies;
        const paths: StoryboardProjectPaths = getStoryboardProjectPaths(request.workspaceRoot);
        const project: StoryboardProject = await projectRepository.read(paths.projectJson);
        const setting: ProjectSetting = mergeProjectSetting(project.setting, request.setting);

        await projectRepository.write(paths.projectJson, { ...project, setting });
        const createdNarrators: string[] = await this.createMissingNarrators(
          request.workspaceRoot,
          request.narratorCards ?? [],
        );

        return { ok: true, kind: 'updated', setting, createdNarrators };
      },
    );
  }

  private async createMissingNarrators(
    workspaceRoot: StoryUri,
    cards: readonly NarratorCard[],
  ): Promise<string[]> {
    const created: string[] = [];
    for (const card of cards) {
      const result: CreateNarratorCardResult = await this.dependencies.narratorCards.create(
        workspaceRoot,
        card,
      );
      if (result.ok) {
        created.push(card.id);
      }
    }

    return created;
  }
}
