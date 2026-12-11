export type {
  ContinuityIssue,
  GrammarIssue,
  SituationWithCharacters,
} from '#ai/services/aiResponseCoercion';
export type {
  GenerateTextOptions,
  OnUsageRecordCallback,
  StoryboardAiServiceOptions,
} from '#ai/services/aiServiceTypes';
export type {
  ExtractCardCandidatesByCharacterOptions,
  ExtractTraitsByCharacterOptions,
} from '#ai/services/CardAiService';
export type {
  ContinuityCheckOptions,
  DraftExpansionContext,
  DraftRevisionAnswer,
  InlineCompletionContext,
} from '#ai/services/DraftAiService';
export { StoryboardAiService } from '#ai/services/AiService';
export { AiTextGateway } from '#ai/services/AiTextGateway';
export { CardAiService } from '#ai/services/CardAiService';
export { DraftAiService } from '#ai/services/DraftAiService';
export { SceneAiService } from '#ai/services/SceneAiService';
export { InterviewAiService } from '#ai/services/InterviewAiService';
export type {
  StudioAgentMessage,
  StudioLookupResolver,
  StudioInvokeResolver,
  StudioAgentRunInput,
  StudioAgentStage,
  StudioAgentRunOptions,
} from '#ai/services/StudioAgentService';
export { StudioAgentService } from '#ai/services/StudioAgentService';
export {
  isAttributed,
  toSituationWithCharacters,
  toGrammarIssue,
  toContinuityIssue,
  toPromptMessages,
} from '#ai/services/aiResponseCoercion';
export type { AiCallObservation, OnAiCallCallback } from '#ai/services/aiServiceTypes';
export { aiGenerateResponseWithUsage, computeCostUsd } from '#ai/rules/cost';
export type { HiddenProviderConsentQuestion } from '#ai/providers/hiddenProviderConsent';
export { requestHiddenProviderConsent } from '#ai/providers/hiddenProviderConsent';
export { BackgroundDescriptionPrompt } from '#ai/prompts/backgroundDescription';
export { BackgroundFactConflictsPrompt } from '#ai/prompts/backgroundFactConflicts';
export type { BackgroundFactExtraction } from '#ai/prompts/backgroundFactExtraction';
export {
  BackgroundFactExtractionPrompt,
  coerceBackgroundFactExtraction,
} from '#ai/prompts/backgroundFactExtraction';
export type { CardCandidateExtraction } from '#ai/prompts/cardCandidateExtraction';
export {
  CardCandidateExtractionPrompt,
  coerceCardCandidateExtraction,
} from '#ai/prompts/cardCandidateExtraction';
export type { RecommendedEntity } from '#ai/prompts/cardRecommendation';
export {
  CardRecommendationPrompt,
  coerceCardRecommendations,
} from '#ai/prompts/cardRecommendation';
export { characterCatchphrases, personaCatchphraseView } from '#ai/prompts/characterCatchphrases';
export { personaKnowledgeView } from '#ai/prompts/characterKnowledge';
export { ChapterPlanPrompt } from '#ai/prompts/chapterPlan';
export type { ChapterSummaryInput } from '#ai/prompts/chapterSummary';
export { ChapterSummaryPrompt } from '#ai/prompts/chapterSummary';
export { ContinuityCheckPrompt } from '#ai/prompts/continuityCheck';
export { DraftConsistencyPrompt } from '#ai/prompts/draftConsistency';
export type { SkeletonFactsInput } from '#ai/prompts/skeletonFacts';
export { SkeletonFactsPrompt } from '#ai/prompts/skeletonFacts';
export type { DraftAugmentScope, DraftAugmentInput } from '#ai/prompts/draftAugment';
export { DraftAugmentPrompt, formatAugmentCards } from '#ai/prompts/draftAugment';
export type { DraftCondenseInput } from '#ai/prompts/draftCondense';
export { DraftCondensePrompt } from '#ai/prompts/draftCondense';
export type { DraftCritiqueInput } from '#ai/prompts/draftCritique';
export { DraftCritiquePrompt } from '#ai/prompts/draftCritique';
export type { DraftExpansionPromptContext } from '#ai/prompts/draftExpansion';
export { DraftExpansionPrompt } from '#ai/prompts/draftExpansion';
export type { DraftRevisionInput } from '#ai/prompts/draftRevision';
export { DraftRevisionPrompt } from '#ai/prompts/draftRevision';
export { GenreFormattingPrompt } from '#ai/prompts/genreFormatting';
export { GrammarCheckPrompt } from '#ai/prompts/grammarCheck';
export type { InlineCompletionPromptContext } from '#ai/prompts/inlineCompletion';
export { InlineCompletionPrompt } from '#ai/prompts/inlineCompletion';
export { NoteExtractionPrompt } from '#ai/prompts/noteExtraction';
export type { InterviewAxesInput } from '#ai/prompts/interviewAxes';
export { InterviewAxesPrompt, coerceInterviewAxes } from '#ai/prompts/interviewAxes';
export type { InterviewAxisScene, InterviewAxisScenesInput } from '#ai/prompts/interviewAxisScenes';
export {
  InterviewAxisScenesPrompt,
  coerceInterviewAxisScenes,
} from '#ai/prompts/interviewAxisScenes';
export type {
  InterviewQuestionPartner,
  InterviewQuestionInput,
  InterviewQuestionPresence,
  InterviewQuestionActor,
  InterviewQuestionAxis,
  InterviewQuestionDraft,
} from '#ai/prompts/interviewQuestion';
export { InterviewQuestionPrompt, coerceInterviewQuestion } from '#ai/prompts/interviewQuestion';
export type {
  InterviewUpdateInput,
  InterviewClassificationDraft,
  InterviewUpdateDraft,
} from '#ai/prompts/interviewUpdate';
export { InterviewUpdatePrompt, coerceInterviewUpdate } from '#ai/prompts/interviewUpdate';
export type { InterviewCardAnswersInput } from '#ai/prompts/interviewCardAnswers';
export {
  InterviewCardAnswersPrompt,
  coerceInterviewCardAnswers,
} from '#ai/prompts/interviewCardAnswers';
export type {
  InterviewDistillInput,
  InterviewRelationSpeechDraft,
  InterviewDistillDraft,
} from '#ai/prompts/interviewDistill';
export { InterviewDistillPrompt, coerceInterviewDistill } from '#ai/prompts/interviewDistill';
export type {
  InterviewRelationSpeechInput,
  InterviewRelationSpeechQuestion,
} from '#ai/prompts/interviewRelationSpeech';
export {
  InterviewRelationSpeechPrompt,
  coerceInterviewRelationSpeech,
} from '#ai/prompts/interviewRelationSpeech';
export type { NarratorInterviewVoice } from '#ai/prompts/narratorInterviewVoice';
export { narratorView, promptListText } from '#ai/prompts/narratorInterviewVoice';
export type {
  NarratorInterviewQuestionInput,
  NarratorInterviewQuestionDraft,
} from '#ai/prompts/narratorInterviewQuestion';
export {
  NarratorInterviewQuestionPrompt,
  coerceNarratorInterviewQuestion,
} from '#ai/prompts/narratorInterviewQuestion';
export type {
  NarratorInterviewAnswer,
  NarratorInterviewDistillInput,
} from '#ai/prompts/narratorInterviewDistill';
export {
  NarratorInterviewDistillPrompt,
  coerceNarratorInterviewDistill,
} from '#ai/prompts/narratorInterviewDistill';
export { NoteCardConsolidationPrompt } from '#ai/prompts/noteCardConsolidation';
export { NoteSynthesisPrompt } from '#ai/prompts/noteSynthesis';
export { OutlineCharactersPrompt } from '#ai/prompts/outlineCharacters';
export { OutlineSynopsisPrompt, briefToUserBlock } from '#ai/prompts/outlineSynopsis';
export { PersonaGenerationPrompt } from '#ai/prompts/personaGeneration';
export type {
  PromptSectionName,
  PromptResource,
  RenderPromptOptions,
} from '#ai/prompts/promptResource';
export {
  PromptResourceError,
  parsePromptResource,
  promptResources,
  promptResourceFingerprint,
  promptResourceKeys,
  renderPrompt,
} from '#ai/prompts/promptResource';
export type { PromptTuningKey, PromptTuningOverrides } from '#ai/prompts/promptTuning';
export {
  applyPromptTuningOverrides,
  promptTuningKeys,
  promptTuning,
} from '#ai/prompts/promptTuning';
export { SceneCoveragePrompt } from '#ai/prompts/sceneCoverage';
export { BeatLocationPrompt } from '#ai/prompts/beatLocation';
export type { SceneBeatsPromptInput } from '#ai/prompts/sceneBeats';
export { SceneBeatsPrompt } from '#ai/prompts/sceneBeats';
export type {
  SceneBeatActorInput,
  SceneBeatProposalOption,
  SceneBeatProposal,
} from '#ai/prompts/sceneBeatActor';
export { SceneBeatActorPrompt, coerceBeatProposal } from '#ai/prompts/sceneBeatActor';
export type { SceneBeatArbiterInput, SceneBeatPassage } from '#ai/prompts/sceneBeatArbiter';
export { SceneBeatArbiterPrompt, splitBeatPassage } from '#ai/prompts/sceneBeatArbiter';
export type { SceneBeatCharacter, SceneBeatDirective } from '#ai/prompts/sceneBeatBlocks';
export {
  renderBeatCharacterBlock,
  renderBeatDirective,
  renderNextBeats,
  parseBeatJsonObject,
} from '#ai/prompts/sceneBeatBlocks';
export type {
  SceneBeatJudgeInput,
  SceneBeatScore,
  SceneBeatVerdict,
} from '#ai/prompts/sceneBeatJudge';
export { SceneBeatJudgePrompt, coerceBeatVerdict } from '#ai/prompts/sceneBeatJudge';
export type { SceneDialogueAttributionInput } from '#ai/prompts/sceneDialogueAttribution';
export { SceneDialogueAttributionPrompt } from '#ai/prompts/sceneDialogueAttribution';
export type { SceneProofreadInput } from '#ai/prompts/sceneProofread';
export { SceneProofreadPrompt } from '#ai/prompts/sceneProofread';
export type {
  SceneDialoguePolishCharacter,
  SceneDialoguePolishInput,
  SceneDialogueRewrite,
  SceneDialoguePolishResult,
} from '#ai/prompts/sceneDialoguePolish';
export { SceneDialoguePolishPrompt, coerceDialogueRewrites } from '#ai/prompts/sceneDialoguePolish';
export type { SceneSectionExpansionInput } from '#ai/prompts/sceneSectionExpansion';
export { SceneSectionExpansionPrompt } from '#ai/prompts/sceneSectionExpansion';
export type { SceneSkeletonInput } from '#ai/prompts/sceneSkeleton';
export { SceneSkeletonPrompt } from '#ai/prompts/sceneSkeleton';
export { SituationExtractionPrompt } from '#ai/prompts/situationExtraction';
export type { StoryStateUpdateInput } from '#ai/prompts/storyStateUpdate';
export { StoryStateUpdatePrompt } from '#ai/prompts/storyStateUpdate';
export type { StudioAgentPromptInput } from '#ai/prompts/studioAgent';
export { StudioAgentPrompt } from '#ai/prompts/studioAgent';
export type { StudioCardAuditPromptInput } from '#ai/prompts/studioCardAudit';
export { StudioCardAuditPrompt } from '#ai/prompts/studioCardAudit';
export { StudioCardSeedPrompt } from '#ai/prompts/studioCardSeed';
export type { StudioValidationPromptInput } from '#ai/prompts/studioValidation';
export { StudioValidationPrompt } from '#ai/prompts/studioValidation';
export { TraitsExtractionPrompt } from '#ai/prompts/traitsExtraction';
export type { TemplateValue, TemplateView, TemplatePartials } from '#ai/prompts/template';
export { TemplateSyntaxError, renderTemplate } from '#ai/prompts/template';
export type { PromptArtifact, PromptConfig, PromptModule } from '#ai/prompts/types';
export type {
  XsVariantRule,
  RichVariantRule,
  PromptVariantRules,
  PromptVariantRulesOverride,
  PromptVariantSelectionInput,
} from '#ai/prompts/promptVariants';
export {
  promptVariantRulesSchema,
  promptVariantRulesOverrideSchema,
  defaultPromptVariantRules,
  overridePromptVariantRules,
  resetPromptVariantRules,
  selectPromptVariant,
} from '#ai/prompts/promptVariants';
export type {
  ProviderClientFactories,
  ProviderFactoryContext,
  ProviderFactory,
} from '#ai/providers/providerFactory';
export {
  registerProviderFactory,
  registeredProviderIds,
  createRegisteredProvider,
  resolveApiKeyProviderOptions,
} from '#ai/providers/providerFactory';
export type { AiProviderRegistryOptions } from '#ai/providers/providerRegistry';
export { AiProviderRegistry, createAiProviderRegistry } from '#ai/providers/providerRegistry';
export type {
  ChatGptLoginFlowDependencies,
  BrowserPrompt,
  ChatGptLoginResult,
  ChatGptLogoutResult,
} from '#ai/providers/chatGptLoginFlow';
export { ChatGptLoginFlow } from '#ai/providers/chatGptLoginFlow';
export {
  chatGptAuthorizeUrl,
  chatGptTokenUrl,
  chatGptDiscoveryUrl,
  chatGptIssuer,
  chatGptResource,
  chatGptCallbackPath,
  chatGptPreferredCallbackPort,
  ChatGptOAuthError,
  createHostId,
  loopbackRedirectUri,
  createAuthorizationAttempt,
  readAuthorizationCallback,
  ChatGptOAuthClient,
  validateIdToken,
  hasPlanUsageScope,
  tokensFromResponse,
  shouldRefreshTokens,
} from '#ai/providers/chatGptOAuth';
export type {
  ChatGptOAuthErrorCode,
  FetchLike,
  AuthorizationAttemptInput,
  AuthorizationAttempt,
  AuthorizedCallback,
  TokenResponse,
  AuthorizationCodeExchange,
  RefreshTokenGrant,
  RefreshTokenRevocation,
  DiscoveryDocument,
  SigningKey,
  IdTokenIdentity,
} from '#ai/providers/chatGptOAuth';
export type { ChatGptProviderOptions, ChatGptModelOption } from '#ai/providers/chatGptProvider';
export { toResponsesInput, ChatGptProvider } from '#ai/providers/chatGptProvider';
export type { ClaudeCodeProviderOptions } from '#ai/providers/claudeCodeProvider';
export { splitCliPrompt, ClaudeCodeProvider } from '#ai/providers/claudeCodeProvider';
export { killRunningCliChildren, NodeCliRunner } from '#ai/providers/nodeCliRunner';
export type { ClaudeClientLike, ClaudeProviderOptions } from '#ai/providers/ClaudeProvider';
export { ClaudeProvider } from '#ai/providers/ClaudeProvider';
export type { GoogleClientLike, GoogleProviderOptions } from '#ai/providers/GoogleProvider';
export { GoogleProvider } from '#ai/providers/GoogleProvider';
export { grokApiBaseUrl, GrokProvider } from '#ai/providers/GrokProvider';
export type { GrokProviderOptions } from '#ai/providers/GrokProvider';
export { MockAiProvider } from '#ai/providers/MockAiProvider';
export type { OllamaClientLike, OllamaProviderOptions } from '#ai/providers/OllamaProvider';
export { OllamaProvider, ThinkingExhaustedOutputError } from '#ai/providers/OllamaProvider';
export type {
  OpenAiClientLike,
  OpenAiProviderOptions,
  OpenAiChatCompletionResponse,
} from '#ai/providers/OpenAiProvider';
export { OpenAiProvider } from '#ai/providers/OpenAiProvider';
export { isTransportFailure, generationFailureCodeOf } from '#ai/providers/transportFailure';
export type { CliRunRequest, CliRunFailure, CliRunResult, ICliRunner } from '#ai/ports/cliRunner';
export { UsageMeter, type UsageMeterSession, isRunBudgetExceeded } from '#ai/rules/usageMeter';
export {
  type StageUsage,
  isSeedHonouredByEveryCall,
  summarizeUsageByStage,
} from '#ai/rules/stageUsage';
export { UsageStore } from '#ai/stores/usageStore';
export { GenerationTraceRecorder, type TraceRunSession } from '#ai/stores/generationTraceRecorder';
export { AiGateway, type AiGatewayDependencies } from '#ai/aiGateway';
export { recordUsageWithoutFailingPaidGeneration } from '#ai/rules/usageSinks';
export { UsageLedgerRecorder } from '#ai/stores/usageLedgerRecorder';
