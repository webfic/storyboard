export {
  NovelManager,
  type NovelManagerDependencies,
  type NovelRunRequest,
  type NovelRunResult,
  type NovelRunSpending,
} from '#novel/novelManager';
export { buildNovelModule, type NovelModuleDependencies } from '#novel/novelModule';
export {
  novelStageLabel,
  overrideNovelPipelinePlan,
  resetNovelPipelinePlan,
  resolveNovelPipelinePlan,
} from '#novel/rules/novelStageCatalog';
export type {
  NovelApprovalKind,
  NovelPipelineDependencies,
  NovelPipelineResult,
  NovelPipelineRunOptions,
} from '#novel/ports/novelPipelineContract';
export { NovelPipeline } from '#novel/useCases/novelPipeline';
