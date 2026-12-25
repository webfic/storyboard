export type { ContinuityIssue, GrammarIssue } from '#ai/services/aiResponseCoercion';
export type { GenerateTextOptions } from '#ai/services/aiServiceTypes';
export type { DraftRevisionAnswer, InlineCompletionContext } from '#ai/services/DraftAiService';
export { StoryboardAiService } from '#ai/services/AiService';
export type { StudioAgentMessage } from '#ai/services/StudioAgentService';
export { computeCostUsd } from '#ai/rules/cost';
export type { HiddenProviderConsentQuestion } from '#ai/providers/hiddenProviderConsent';
export { requestHiddenProviderConsent } from '#ai/providers/hiddenProviderConsent';
export type { BackgroundFactExtraction } from '#ai/prompts/backgroundFactExtraction';
export type { CardCandidateExtraction } from '#ai/prompts/cardCandidateExtraction';
export type { RecommendedEntity } from '#ai/prompts/cardRecommendation';
export { characterCatchphrases } from '#ai/prompts/characterCatchphrases';
export type { DraftAugmentScope } from '#ai/prompts/draftAugment';
export { formatAugmentCards } from '#ai/prompts/draftAugment';
export type { DraftRevisionInput } from '#ai/prompts/draftRevision';
export { NoteExtractionPrompt } from '#ai/prompts/noteExtraction';
export type {
  InterviewQuestionPartner,
  InterviewQuestionInput,
  InterviewQuestionPresence,
  InterviewQuestionActor,
  InterviewQuestionAxis,
  InterviewQuestionDraft,
} from '#ai/prompts/interviewQuestion';
export type {
  InterviewClassificationDraft,
  InterviewUpdateDraft,
} from '#ai/prompts/interviewUpdate';
export type { InterviewDistillDraft } from '#ai/prompts/interviewDistill';
export type { InterviewRelationSpeechQuestion } from '#ai/prompts/interviewRelationSpeech';
export type { NarratorInterviewVoice } from '#ai/prompts/narratorInterviewVoice';
export type { NarratorInterviewQuestionDraft } from '#ai/prompts/narratorInterviewQuestion';
export type { NarratorInterviewAnswer } from '#ai/prompts/narratorInterviewDistill';
export { NoteCardConsolidationPrompt } from '#ai/prompts/noteCardConsolidation';
export { NoteSynthesisPrompt } from '#ai/prompts/noteSynthesis';
export {
  PromptResourceError,
  promptResources,
  promptResourceFingerprint,
  promptResourceKeys,
} from '#ai/prompts/promptResource';
export type { PromptTuningOverrides } from '#ai/prompts/promptTuning';
export {
  applyPromptTuningOverrides,
  promptTuningKeys,
  promptTuning,
} from '#ai/prompts/promptTuning';
export type { SceneBeatProposal } from '#ai/prompts/sceneBeatActor';
export type { SceneBeatPassage } from '#ai/prompts/sceneBeatArbiter';
export type { SceneBeatCharacter, SceneBeatDirective } from '#ai/prompts/sceneBeatBlocks';
export type { SceneBeatVerdict } from '#ai/prompts/sceneBeatJudge';
export type {
  SceneDialogueRewrite,
  SceneDialoguePolishResult,
} from '#ai/prompts/sceneDialoguePolish';
export type { PromptConfig } from '#ai/prompts/types';
export {
  promptVariantRulesOverrideSchema,
  overridePromptVariantRules,
  resetPromptVariantRules,
} from '#ai/prompts/promptVariants';
export { AiProviderRegistry, createAiProviderRegistry } from '#ai/providers/providerRegistry';
export { CallTurns } from '#ai/providers/callTurns';
export type { ChatGptLogoutResult } from '#ai/providers/chatGptLoginFlow';
export { ChatGptLoginFlow } from '#ai/providers/chatGptLoginFlow';
export { ChatGptOAuthError } from '#ai/providers/chatGptOAuth';
export type { FetchLike } from '#ai/providers/chatGptOAuth';
export { ChatGptProvider } from '#ai/providers/chatGptProvider';
export { killRunningCliChildren } from '#ai/providers/nodeCliRunner';
export { UsageMeter, type UsageMeterSession, isRunBudgetExceeded } from '#ai/rules/usageMeter';
export {
  type StageUsage,
  isSeedHonouredByEveryCall,
  summarizeUsageByStage,
} from '#ai/rules/stageUsage';
export { GenerationTraceRecorder, type TraceRunSession } from '#ai/stores/generationTraceRecorder';
export { AiGateway } from '#ai/aiGateway';
export { recordUsageWithoutFailingPaidGeneration } from '#ai/rules/usageSinks';
export { UsageLedgerRecorder } from '#ai/stores/usageLedgerRecorder';
