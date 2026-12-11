import type {
  AiGateway,
  GenerationTraceRecorder,
  UsageLedgerRecorder,
  UsageMeter,
} from '@storyboard/story-ai';
import type { ChapterSummaryLedger, MemoryStores } from '@storyboard/story-memory';
import type { DraftStores, SceneNarrationResolver } from '@storyboard/story-drafts';
import type { ManuscriptAssemblyRepository } from '#app/manuscript/manuscriptAssemblyRepository';
import type { NoteStores } from '@storyboard/story-notes';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import type { PlanningStores } from '@storyboard/story-planning';
import type { CardStores, WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger, IWorkspaceLocator } from '@storyboard/story-host';
import type { IWorkspaceStores, WorkspaceCaches } from '@storyboard/story-cache';
import type { AiProviderRegistry } from '@storyboard/story-ai';
import type { ConfigBridge, SecretStore } from '@storyboard/story-settings';
import type { SettingsManager } from '#app/settings/settingsManager';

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
  readonly draftStores: DraftStores;
  readonly manuscriptAssembly: ManuscriptAssemblyRepository;
  readonly noteStores: NoteStores;
  readonly summaries: ChapterSummaryLedger;
  readonly aiGateway: AiGateway;
  readonly providerRegistry: AiProviderRegistry;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly workspaceStores: IWorkspaceStores;
  readonly sceneNarration: SceneNarrationResolver;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
}
