import type { MemoryManager } from '#app/memory/memoryManager';
import {
  WorkspaceInitializer,
  type CreateWorkspaceRequest,
  type CreateWorkspaceResult,
} from '#app/workspace/workspaceInitializer';
import {
  WorkspaceBundleAuditor,
  type WorkspaceBundleAudit,
} from '#app/workspace/workspaceBundleAuditor';
import { type WorkspaceScenes, SceneRenumberer } from '@storyboard/story-scenes';
import { type SceneRenameJournal } from '@storyboard/story-cache';
import { type WorkspaceCards } from '@storyboard/story-cards';
import { type IFileSystem, type IStoryboardLogger } from '@storyboard/story-host';
import { type WorkspaceCaches } from '@storyboard/story-cache';
import {
  getStoryboardProjectPaths,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import type {
  StoryUri,
} from '@storyboard/story-format';
import {
  type IResourceOverrideLoader,
  type ResourceOverrideReport,
} from '#app/workspace/resourceOverrideLoader';
import { ProjectUpgrader, type ProjectUpgradeReading } from '#app/workspace/projectUpgrader';
import type { RunGate } from '#app/workspace/runGate';
import type { WorkspaceRunLocks } from '@storyboard/story-workspace';
import { WorkspaceFormatGuard, type WorkspaceFormatCheck } from '@storyboard/story-planning';

export interface WorkspaceManagerDependencies {
  readonly fileSystem: IFileSystem;
  readonly resourceOverrides: IResourceOverrideLoader;
  readonly runLocks: WorkspaceRunLocks;
  readonly runGate: RunGate;
  readonly logger: IStoryboardLogger;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly caches: WorkspaceCaches;
  readonly memory: Pick<MemoryManager, 'sealStoryState'>;
}

export interface WorkspaceRepairResult {
  readonly addedAgentGuides: readonly string[];
  readonly sealedSceneOrders: readonly number[];
  readonly hasResumedSceneRenumbering: boolean;
  readonly reassignedPaths: readonly string[];
}

export class WorkspaceManager {
  public constructor(private readonly deps: WorkspaceManagerDependencies) {}

  public get runLocks(): WorkspaceRunLocks {
    return this.deps.runLocks;
  }

  public get runGate(): RunGate {
    return this.deps.runGate;
  }

  public create(request: CreateWorkspaceRequest): Promise<CreateWorkspaceResult> {
    return this.createInitializer().createWorkspace(request);
  }

  public async repair(workspaceRoot: StoryUri): Promise<WorkspaceRepairResult> {
    await this.refuseUnsupportedFormat(workspaceRoot);
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const initializer: WorkspaceInitializer = this.createInitializer();

    await initializer.createDirectories(paths);
    await initializer.ensureGitignore(paths.gitignore);
    const hasResumedSceneRenumbering: boolean = await this.createSceneRenumberer().resume(
      workspaceRoot,
    );
    const reassignedPaths: readonly string[] = await this.deps.cards.reassignCopiedIds(workspaceRoot);
    await this.createSceneRenumberer().renumber(workspaceRoot);
    const addedAgentGuides: string[] = await initializer.writeAgentGuidesIfMissing(paths);
    const sealedSceneOrders: readonly number[] = await this.deps.memory.sealStoryState(
      workspaceRoot,
    );

    return { addedAgentGuides, sealedSceneOrders, hasResumedSceneRenumbering, reassignedPaths };
  }

  public auditBundles(workspaceRoot: StoryUri): Promise<WorkspaceBundleAudit> {
    return new WorkspaceBundleAuditor({
      fileSystem: this.deps.fileSystem,
      caches: this.deps.caches,
      cards: this.deps.cards,
      scenes: this.deps.scenes,
    }).audit(workspaceRoot);
  }

  public findUnfinishedSceneRenumbering(
    workspaceRoot: StoryUri,
  ): Promise<SceneRenameJournal | undefined> {
    return this.createSceneRenumberer().findUnfinished(workspaceRoot);
  }

  private createSceneRenumberer(): SceneRenumberer {
    return new SceneRenumberer({
      fileSystem: this.deps.fileSystem,
      caches: this.deps.caches,
      scenes: this.deps.scenes,
    });
  }

  public async prepare(workspaceRoot: StoryUri): Promise<ResourceOverrideReport> {
    await this.refuseUnsupportedFormat(workspaceRoot);
    return await this.deps.resourceOverrides.load();
  }

  public checkFormat(workspaceRoot: StoryUri): Promise<WorkspaceFormatCheck> {
    return new WorkspaceFormatGuard(this.deps.fileSystem).check(workspaceRoot);
  }

  public planUpgrade(workspaceRoot: StoryUri): Promise<ProjectUpgradeReading> {
    return new ProjectUpgrader(this.deps.fileSystem).plan(workspaceRoot);
  }

  public applyUpgrade(workspaceRoot: StoryUri): Promise<ProjectUpgradeReading> {
    return new ProjectUpgrader(this.deps.fileSystem).apply(workspaceRoot);
  }

  private refuseUnsupportedFormat(workspaceRoot: StoryUri): Promise<void> {
    return new WorkspaceFormatGuard(this.deps.fileSystem).refuse(workspaceRoot);
  }

  private createInitializer(): WorkspaceInitializer {
    return new WorkspaceInitializer(this.deps.fileSystem, this.deps.cards);
  }
}
