import type { IFileSystem } from '@storyboard/story-host';
import type {
  ApplyStoryCardTargetsResult,
  ApplyStoryProposals,
  ProposeStoryCardTargetsResult,
} from '#planning/useCases/applyStoryProposals';
import type {
  BuildStoryCardsProposal,
  BuildStoryCardsRequest,
  BuildStoryCardsUseCase,
  StoryCardTarget,
} from '#planning/useCases/buildStoryCardsUseCase';
import type { CompleteStoryScenesUseCase } from '#planning/useCases/completeStoryScenesUseCase';
import type { GenerateOutlineUseCase } from '#planning/useCases/generateOutlineUseCase';
import type { SeedScenesUseCase } from '#planning/useCases/seedScenesUseCase';
import type { StoryFileSnapshot } from '#planning/ports/storyFeatureSource';
import type {
  UpdateProjectContractRequest,
  UpdateProjectContractResult,
  UpdateProjectContractUseCase,
} from '#planning/useCases/updateProjectContractUseCase';
import { ProjectRepository } from '#planning/stores/projectRepository';
import {
  WorkspaceFormatGuard,
  type WorkspaceFormatCheck,
} from '#planning/stores/workspaceFormatGuard';
import {
  getStoryboardProjectPaths,
  type StoryboardProject,
  type StoryUri,
} from '@storyboard/story-model';

export interface ProjectManagerDependencies {
  readonly fileSystem: IFileSystem;
  readonly updateProjectContractUseCase: UpdateProjectContractUseCase;
  readonly buildStoryCardsUseCase: BuildStoryCardsUseCase;
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
  readonly generateOutlineUseCase: GenerateOutlineUseCase;
  readonly seedScenesUseCase: SeedScenesUseCase;
}

export class ProjectManager {
  public constructor(private readonly deps: ProjectManagerDependencies) {}

  public get outlineGenerator(): GenerateOutlineUseCase {
    return this.deps.generateOutlineUseCase;
  }

  public get sceneSeeder(): SeedScenesUseCase {
    return this.deps.seedScenesUseCase;
  }

  public get sceneCompleter(): CompleteStoryScenesUseCase {
    return this.deps.completeStoryScenesUseCase;
  }

  public get storyProposals(): ApplyStoryProposals {
    return this.deps.applyStoryProposals;
  }

  public read(workspaceRoot: StoryUri): Promise<StoryboardProject> {
    return new ProjectRepository(this.deps.fileSystem).read(
      getStoryboardProjectPaths(workspaceRoot).projectJson,
    );
  }

  public checkFormat(workspaceRoot: StoryUri): Promise<WorkspaceFormatCheck> {
    return new WorkspaceFormatGuard(this.deps.fileSystem).check(workspaceRoot);
  }

  public updateContract(
    request: UpdateProjectContractRequest,
  ): Promise<UpdateProjectContractResult> {
    return this.deps.updateProjectContractUseCase.execute(request);
  }

  public buildCardsFromScenes(request: BuildStoryCardsRequest): Promise<BuildStoryCardsProposal> {
    return this.deps.buildStoryCardsUseCase.execute(request);
  }

  public applyCardTargets(
    workspaceRoot: StoryUri,
    targets: readonly StoryCardTarget[],
  ): Promise<ApplyStoryCardTargetsResult> {
    return this.deps.applyStoryProposals.applyCardTargets(workspaceRoot, targets);
  }

  public proposeCardTargets(
    workspaceRoot: StoryUri,
    targets: readonly StoryCardTarget[],
  ): Promise<ProposeStoryCardTargetsResult> {
    return this.deps.applyStoryProposals.proposeCardTargets(workspaceRoot, targets);
  }

  public hasCurrentCardSources(snapshots: readonly StoryFileSnapshot[]): Promise<boolean> {
    return this.deps.buildStoryCardsUseCase.hasCurrentSources(snapshots);
  }
}
