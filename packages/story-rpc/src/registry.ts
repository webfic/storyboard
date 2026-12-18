import { z } from 'zod';

import {
  aiGenerateRequestPayloadSchema,
  aiGenerateResponsePayloadSchema,
  aiGenerateStreamRequestPayloadSchema,
  aiGenerateStreamResponsePayloadSchema,
  aiProvidersCheckConnectionRequestPayloadSchema,
  aiProvidersCheckConnectionResponsePayloadSchema,
  aiProvidersListRequestPayloadSchema,
  aiProvidersListResponsePayloadSchema,
} from '#rpc/ai';
import {
  cardsDeleteRequestPayloadSchema,
  cardsDeleteResponsePayloadSchema,
  cardsListRequestPayloadSchema,
  cardsListResponsePayloadSchema,
  cardsPendingRequestPayloadSchema,
  cardsPendingListResponsePayloadSchema,
  cardsPendingSettleResponsePayloadSchema,
} from '#rpc/cards';
import {
  projectReadContractRequestPayloadSchema,
  projectReadContractResponsePayloadSchema,
  projectUpdateContractRequestPayloadSchema,
  projectUpdateContractResponsePayloadSchema,
} from '#rpc/project';
import {
  scenesGenerateDraftRequestPayloadSchema,
  scenesGenerateDraftResponsePayloadSchema,
  scenesListRequestPayloadSchema,
  scenesListResponsePayloadSchema,
} from '#rpc/scenes';
import {
  secretsDeleteApiKeyRequestPayloadSchema,
  secretsDeleteApiKeyResponsePayloadSchema,
  secretsWriteApiKeyRequestPayloadSchema,
  secretsWriteApiKeyResponsePayloadSchema,
} from '#rpc/secrets';
import {
  settingsMutationOkResponsePayloadSchema,
  settingsReadRequestPayloadSchema,
  settingsReadResponsePayloadSchema,
  settingsUpdateDefaultProviderRequestPayloadSchema,
  settingsUpdateProviderBaseUrlRequestPayloadSchema,
  settingsUpdateProviderModelRequestPayloadSchema,
  settingsUpdateSettingValueRequestPayloadSchema,
  settingsUpdateTaskAiConfigRequestPayloadSchema,
} from '#rpc/settings';
import {
  studioCreateRequestPayloadSchema,
  studioCreateResponsePayloadSchema,
  studioChatCancelRequestPayloadSchema,
  studioChatCancelResponsePayloadSchema,
  studioChatSendRequestPayloadSchema,
  studioChatSendResponsePayloadSchema,
  studioFollowUpDismissRequestPayloadSchema,
  studioFollowUpDismissResponsePayloadSchema,
  studioFollowUpListRequestPayloadSchema,
  studioFollowUpListResponsePayloadSchema,
  studioProposalApplyRequestPayloadSchema,
  studioProposalApplyResponsePayloadSchema,
  studioSessionLatestRequestPayloadSchema,
  studioSessionLatestResponsePayloadSchema,
  studioSessionListRequestPayloadSchema,
  studioSessionListResponsePayloadSchema,
  studioSessionLoadRequestPayloadSchema,
  studioSessionLoadResponsePayloadSchema,
  studioSessionSaveRequestPayloadSchema,
  studioSessionSaveResponsePayloadSchema,
  studioStageRequestPayloadSchema,
  studioStageResponsePayloadSchema,
} from '#rpc/studio';
import { usageReadRequestPayloadSchema, usageReadResponsePayloadSchema } from '#rpc/usage';
import {
  interviewsAnswerRequestPayloadSchema,
  interviewsAnswerResponsePayloadSchema,
  interviewsConfirmRequestPayloadSchema,
  interviewsConfirmResponsePayloadSchema,
  interviewsFinishResponsePayloadSchema,
  interviewsNextResponsePayloadSchema,
  interviewsSessionRequestPayloadSchema,
  interviewsStartRequestPayloadSchema,
  interviewsStartResponsePayloadSchema,
} from '#rpc/interviews';

export const storyboardRequestPayloadSchemas = {
  'cards.list': cardsListRequestPayloadSchema,
  'cards.delete': cardsDeleteRequestPayloadSchema,
  'cards.pending.list': cardsPendingRequestPayloadSchema,
  'cards.pending.apply': cardsPendingRequestPayloadSchema,
  'cards.pending.discard': cardsPendingRequestPayloadSchema,
  'scenes.list': scenesListRequestPayloadSchema,
  'scenes.generateDraft': scenesGenerateDraftRequestPayloadSchema,
  'ai.providers.list': aiProvidersListRequestPayloadSchema,
  'ai.providers.checkConnection': aiProvidersCheckConnectionRequestPayloadSchema,
  'ai.generate': aiGenerateRequestPayloadSchema,
  'ai.generateStream': aiGenerateStreamRequestPayloadSchema,
  'settings.read': settingsReadRequestPayloadSchema,
  'settings.updateDefaultProvider': settingsUpdateDefaultProviderRequestPayloadSchema,
  'settings.updateProviderModel': settingsUpdateProviderModelRequestPayloadSchema,
  'settings.updateProviderBaseUrl': settingsUpdateProviderBaseUrlRequestPayloadSchema,
  'settings.updateTaskAiConfig': settingsUpdateTaskAiConfigRequestPayloadSchema,
  'settings.updateSettingValue': settingsUpdateSettingValueRequestPayloadSchema,
  'secrets.writeApiKey': secretsWriteApiKeyRequestPayloadSchema,
  'secrets.deleteApiKey': secretsDeleteApiKeyRequestPayloadSchema,
  'project.readContract': projectReadContractRequestPayloadSchema,
  'project.updateContract': projectUpdateContractRequestPayloadSchema,
  'studio.chat.send': studioChatSendRequestPayloadSchema,
  'studio.chat.cancel': studioChatCancelRequestPayloadSchema,
  'studio.create': studioCreateRequestPayloadSchema,
  'studio.proposal.apply': studioProposalApplyRequestPayloadSchema,
  'studio.followUp.list': studioFollowUpListRequestPayloadSchema,
  'studio.followUp.dismiss': studioFollowUpDismissRequestPayloadSchema,
  'studio.stage': studioStageRequestPayloadSchema,
  'studio.session.save': studioSessionSaveRequestPayloadSchema,
  'studio.session.list': studioSessionListRequestPayloadSchema,
  'studio.session.latest': studioSessionLatestRequestPayloadSchema,
  'studio.session.load': studioSessionLoadRequestPayloadSchema,
  'usage.read': usageReadRequestPayloadSchema,
  'interviews.start': interviewsStartRequestPayloadSchema,
  'interviews.next': interviewsSessionRequestPayloadSchema,
  'interviews.answer': interviewsAnswerRequestPayloadSchema,
  'interviews.confirm': interviewsConfirmRequestPayloadSchema,
  'interviews.finish': interviewsSessionRequestPayloadSchema,
} satisfies Readonly<Record<string, z.ZodType>>;

export const storyboardResponsePayloadSchemas = {
  'cards.list': cardsListResponsePayloadSchema,
  'cards.delete': cardsDeleteResponsePayloadSchema,
  'cards.pending.list': cardsPendingListResponsePayloadSchema,
  'cards.pending.apply': cardsPendingSettleResponsePayloadSchema,
  'cards.pending.discard': cardsPendingSettleResponsePayloadSchema,
  'scenes.list': scenesListResponsePayloadSchema,
  'scenes.generateDraft': scenesGenerateDraftResponsePayloadSchema,
  'ai.providers.list': aiProvidersListResponsePayloadSchema,
  'ai.providers.checkConnection': aiProvidersCheckConnectionResponsePayloadSchema,
  'ai.generate': aiGenerateResponsePayloadSchema,
  'ai.generateStream': aiGenerateStreamResponsePayloadSchema,
  'settings.read': settingsReadResponsePayloadSchema,
  'settings.updateDefaultProvider': settingsMutationOkResponsePayloadSchema,
  'settings.updateProviderModel': settingsMutationOkResponsePayloadSchema,
  'settings.updateProviderBaseUrl': settingsMutationOkResponsePayloadSchema,
  'settings.updateTaskAiConfig': settingsMutationOkResponsePayloadSchema,
  'settings.updateSettingValue': settingsMutationOkResponsePayloadSchema,
  'secrets.writeApiKey': secretsWriteApiKeyResponsePayloadSchema,
  'secrets.deleteApiKey': secretsDeleteApiKeyResponsePayloadSchema,
  'project.readContract': projectReadContractResponsePayloadSchema,
  'project.updateContract': projectUpdateContractResponsePayloadSchema,
  'studio.chat.send': studioChatSendResponsePayloadSchema,
  'studio.chat.cancel': studioChatCancelResponsePayloadSchema,
  'studio.create': studioCreateResponsePayloadSchema,
  'studio.proposal.apply': studioProposalApplyResponsePayloadSchema,
  'studio.followUp.list': studioFollowUpListResponsePayloadSchema,
  'studio.followUp.dismiss': studioFollowUpDismissResponsePayloadSchema,
  'studio.stage': studioStageResponsePayloadSchema,
  'studio.session.save': studioSessionSaveResponsePayloadSchema,
  'studio.session.list': studioSessionListResponsePayloadSchema,
  'studio.session.latest': studioSessionLatestResponsePayloadSchema,
  'studio.session.load': studioSessionLoadResponsePayloadSchema,
  'usage.read': usageReadResponsePayloadSchema,
  'interviews.start': interviewsStartResponsePayloadSchema,
  'interviews.next': interviewsNextResponsePayloadSchema,
  'interviews.answer': interviewsAnswerResponsePayloadSchema,
  'interviews.confirm': interviewsConfirmResponsePayloadSchema,
  'interviews.finish': interviewsFinishResponsePayloadSchema,
} satisfies Readonly<Record<string, z.ZodType>>;

export type StoryboardRequestMethod = keyof typeof storyboardRequestPayloadSchemas;
export type StoryboardResponseMethod = keyof typeof storyboardResponsePayloadSchemas;

export type StoryboardRequestPayload<M extends StoryboardRequestMethod> = z.infer<
  (typeof storyboardRequestPayloadSchemas)[M]
>;

export type StoryboardResponsePayload<M extends StoryboardResponseMethod> = z.infer<
  (typeof storyboardResponsePayloadSchemas)[M]
>;
