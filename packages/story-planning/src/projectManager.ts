import type { AiGateway } from '@storyboard/story-ai';
import type { IWorkspaceStores } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { PlanningStores } from '#planning/planningModule';
import {
  type ApplyStoryCardTargetsResult,
  ApplyStoryProposals,
  type ProposeStoryCardTargetsResult,
} from '#planning/useCases/applyStoryProposals';
import {
  type BuildStoryCardsProposal,
  type BuildStoryCardsRequest,
  BuildStoryCardsUseCase,
  type StoryCardTarget,
} from '#planning/useCases/buildStoryCardsUseCase';
import { CompleteStoryScenesUseCase } from '#planning/useCases/completeStoryScenesUseCase';
import { GenerateOutlineUseCase } from '#planning/useCases/generateOutlineUseCase';
import { SeedScenesUseCase } from '#planning/useCases/seedScenesUseCase';
import {
  type UpdateProjectContractRequest,
  type UpdateProjectContractResult,
  UpdateProjectContractUseCase,
} from '#planning/useCases/updateProjectContractUseCase';
import { ProjectRepository } from '#planning/stores/projectRepository';
import {
  WorkspaceFormatGuard,
  type WorkspaceFormatCheck,
} from '#planning/stores/workspaceFormatGuard';
import {
  getStoryboardProjectPaths,
  type ICardWriterRepository,
  type INarratorCardRepository,
  type StoryboardProject,
  type StoryFileSnapshot,
  type StoryUri,
} from '@storyboard/story-model';

export interface ProjectManagerDependencies {
  readonly stores: PlanningStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly cardWriter: ICardWriterRepository;
  readonly narratorCards: INarratorCardRepository;
  readonly workspaceStores: IWorkspaceStores;
}

export interface ProjectManagerParts {
  readonly fileSystem: IFileSystem;
  readonly updateProjectContractUseCase: UpdateProjectContractUseCase;
  readonly buildStoryCardsUseCase: BuildStoryCardsUseCase;
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
  readonly generateOutlineUseCase: GenerateOutlineUseCase;
  readonly seedScenesUseCase: SeedScenesUseCase;
}

export class ProjectManager {
  private readonly deps: ProjectManagerParts;

  public constructor(dependencies: ProjectManagerDependencies) {
    this.deps = this.buildParts(dependencies);
  }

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

  private buildParts(dependencies: ProjectManagerDependencies): ProjectManagerParts {
    const { stores, fileSystem, logger, aiGateway, cards, scenes, cardWriter } = dependencies;

    return {
      fileSystem,
      updateProjectContractUseCase: new UpdateProjectContractUseCase({
        logger,
        project: stores.project,
        narratorCards: dependencies.narratorCards,
      }),
      buildStoryCardsUseCase: new BuildStoryCardsUseCase({
        aiGateway,
        storyFeatures: stores.storyFeatures,
      }),
      applyStoryProposals: new ApplyStoryProposals({
        cards,
        scenes,
        workspaceStores: dependencies.workspaceStores,
      }),
      completeStoryScenesUseCase: new CompleteStoryScenesUseCase({
        aiGateway,
        storyFeatures: stores.storyFeatures,
      }),
      generateOutlineUseCase: new GenerateOutlineUseCase({
        logger,
        aiGateway,
        outline: stores.outline,
        novelOutline: stores.outline,
        cardWriter,
      }),
      seedScenesUseCase: new SeedScenesUseCase({
        logger,
        fileSystem,
        sceneSeeds: stores.sceneSeeds,
        novelOutline: stores.outline,
      }),
    };
  }
}
