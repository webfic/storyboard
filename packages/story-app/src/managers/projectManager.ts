import type { IFileSystem } from '@storyboard/story-host';
import type {
  ApplyStoryCardTargetsResult,
  ApplyStoryProposals,
  BuildStoryCardsProposal,
  BuildStoryCardsRequest,
  BuildStoryCardsUseCase,
  ProposeStoryCardTargetsResult,
  StoryCardTarget,
  StoryFileSnapshot,
  UpdateProjectContractRequest,
  UpdateProjectContractResult,
  UpdateProjectContractUseCase,
} from '@storyboard/story-engine';
import { ProjectRepository } from '@storyboard/story-engine';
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
}

export class ProjectManager {
  public constructor(private readonly deps: ProjectManagerDependencies) {}

  public read(workspaceRoot: StoryUri): Promise<StoryboardProject> {
    return new ProjectRepository(this.deps.fileSystem).read(
      getStoryboardProjectPaths(workspaceRoot).projectJson,
    );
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
