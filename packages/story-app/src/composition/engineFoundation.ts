import type {
  AiServices,
  HostAdapters,
  SceneRunReporter,
  UsageLedgerRecorder,
  UsageMeter,
  WorkspaceRepositories,
  WorkspaceRunLocks,
} from '@storyboard/story-engine';

export interface EngineFoundation {
  readonly host: HostAdapters;
  readonly ai: AiServices;
  readonly repositories: WorkspaceRepositories;
  readonly runLocks: WorkspaceRunLocks;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
  readonly sceneRunReporter: SceneRunReporter;
}
