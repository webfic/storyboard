export {
  NovelManager,
  type NovelManagerDependencies,
  type NovelRunRequest,
  type NovelRunResult,
  type NovelRunSpending,
} from '#novel/novelManager';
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
export { NovelReviewRepository } from '#novel/stores/novelReviewRepository';
export { NovelRunStateRepository } from '#novel/stores/novelRunStateRepository';
export type {
  INovelReviewRepository,
  INovelRunStateRepository,
} from '#novel/ports/novelPipelinePorts';
