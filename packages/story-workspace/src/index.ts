export type {
  IResourceOverrideLoader,
  ResourceOverrideApplied,
  ResourceOverrideKind,
  ResourceOverrideProblem,
  ResourceOverrideReport,
} from '#workspace/ports/resourceOverrideLoader';
export { buildWorkspaceModule, type WorkspaceModuleDependencies } from '#workspace/workspaceModule';
export {
  RunGate,
  type RunGateDependencies,
  type WorkspaceHoldResult,
} from '#workspace/useCases/runGate';
export type { WorkspaceBundleAudit } from '#workspace/useCases/workspaceBundleAuditor';
export {
  WorkspaceManager,
  type WorkspaceManagerDependencies,
  type WorkspaceRepairResult,
} from '#workspace/workspaceManager';
export { type AcquireWorkspaceRunLockResult, RunLockStore } from '#workspace/stores/runLockStore';
export {
  type CreateWorkspaceResult,
  WorkspaceInitializer,
} from '#workspace/useCases/workspaceInitializer';
export { WorkspaceRunLocks } from '#workspace/stores/workspaceRunLock';
export { createWorkspaceAgentGuide } from '#workspace/rules/workspaceAgentGuide';
