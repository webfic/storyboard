import type {
  AiGateway,
  GenerationTraceRecorder,
  UsageLedgerRecorder,
  UsageMeter,
} from '@storyboard/story-ai';
import type { ChapterSummaryLedger } from '@storyboard/story-memory';
import type { MemoryStores } from '#app/composition/memoryStores';
import type { SceneNarrationResolver } from '@storyboard/story-drafts';
import type { DraftStores } from '#app/composition/draftStores';
import type { ManuscriptAssemblyRepository } from '#app/manuscript/manuscriptAssemblyRepository';
import type { NoteStores } from '#app/composition/noteStores';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { SceneStores } from '#app/composition/sceneStores';
import type { PlanningStores } from '#app/composition/planningStores';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { CardStores } from '#app/composition/cardStores';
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
