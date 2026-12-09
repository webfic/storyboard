import type {
  AiGateway,
  GenerationTraceRecorder,
  UsageLedgerRecorder,
  UsageMeter,
} from '@storyboard/story-ai';
import type { ChapterSummaryLedger, MemoryStores } from '@storyboard/story-memory';
import type { SceneNarrationResolver, SceneRunReporter } from '@storyboard/story-drafts';
import type { WorkspaceRunLocks } from '@storyboard/story-engine';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import type { PlanningStores } from '@storyboard/story-planning';
import type { CardStores, WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger, IWorkspaceLocator } from '@storyboard/story-host';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { AiProviderRegistry } from '@storyboard/story-ai';
import type { ConfigBridge, SecretStore, SettingsManager } from '@storyboard/story-settings';
import type { WorkspaceRepositories } from '#app/composition/workspaceRepositories';

export interface EngineFoundation {
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly logger: IStoryboardLogger;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
  readonly settings: SettingsManager;
  readonly generator: string;
  readonly caches: WorkspaceCaches;
  readonly cardStores: CardStores;
  readonly cards: WorkspaceCards;
  readonly sceneStores: SceneStores;
  readonly scenes: WorkspaceScenes;
  readonly planningStores: PlanningStores;
  readonly memoryStores: MemoryStores;
  readonly summaries: ChapterSummaryLedger;
  readonly aiGateway: AiGateway;
  readonly providerRegistry: AiProviderRegistry;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly repositories: WorkspaceRepositories;
  readonly sceneNarration: SceneNarrationResolver;
  readonly runLocks: WorkspaceRunLocks;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
  readonly sceneRunReporter: SceneRunReporter;
}
