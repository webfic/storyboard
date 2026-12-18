import type { StoryboardApplication, StudioChatStage } from '@storyboard/story-app';
import type { StudioTarget } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { SettingsConfigFiles } from '@storyboard/story-rpc';

import { AiRpc, UsageRpc } from '#rpc-host/aiRpcHandlers';
import { CardRpc } from '#rpc-host/cardRpcHandlers';
import { ContractRpc } from '#rpc-host/contractRpcHandlers';
import { SceneRpc } from '#rpc-host/sceneRpcHandlers';
import { DraftRpc } from '#rpc-host/draftRpcHandlers';
import { ManuscriptRpc } from '#rpc-host/manuscriptRpcHandlers';
import { NovelRpc } from '#rpc-host/novelRpcHandlers';
import { WorkspaceRpc } from '#rpc-host/workspaceRpcHandlers';
import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';
import { SettingsRpc } from '#rpc-host/settingsRpcHandlers';
import { StudioChatRpc } from '#rpc-host/studioChatRpcHandlers';
import { StudioCreateRpc } from '#rpc-host/studioCreateRpcHandlers';
import { StudioFollowUpRpc } from '#rpc-host/studioFollowUpRpcHandlers';
import { StudioInterviewRpc } from '#rpc-host/studioInterviewRpcHandlers';
import { StudioPendingRpc } from '#rpc-host/studioPendingRpcHandlers';
import { StudioProposalRpc } from '#rpc-host/studioProposalRpcHandlers';
import { StudioSessionRpc } from '#rpc-host/studioSessionRpcHandlers';
import { StudioStageRpc } from '#rpc-host/studioStageRpcHandlers';

export interface ScreenRpcHandlersDependencies {
  readonly app: StoryboardApplication;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly parseUri: (text: string) => StoryUri;
  readonly configFiles: () => SettingsConfigFiles;
  readonly publish: (method: string, payload: unknown) => void;
  readonly getNewWorkFolder: () => StoryUri | undefined;
  readonly onWorkCreated: () => void;
}

const targetWithoutEditor: StudioTarget = { kind: 'none', hasSelection: false };

export class ScreenRpcHandlers {
  public constructor(private readonly deps: ScreenRpcHandlersDependencies) {}

  public all(): StoryboardRpcHandlers {
    return {
      ...this.engineHandlers(),
      ...this.studioHandlers(),
    };
  }

  private engineHandlers(): StoryboardRpcHandlers {
    const { app, getProjectRoot, parseUri } = this.deps;

    return {
      ...new AiRpc(app.ai, { onStreamChunk: this.publishStreamChunk }).handlers(),
      ...new UsageRpc({ recorder: app.usageLedger, getProjectRoot }).handlers(),
      ...new SettingsRpc({
        settings: app.settings,
        ai: app.ai,
        configFiles: this.deps.configFiles,
      }).handlers(),
      ...new ContractRpc({ project: app.project, cards: app.cards, getProjectRoot }).handlers(),
      ...new CardRpc({ cards: app.cards, getProjectRoot, parseUri }).handlers(),
      ...new SceneRpc({
        drafts: app.drafts,
        runGate: app.runGate,
        getProjectRoot,
        parseUri,
      }).handlers(),
      ...new DraftRpc({ drafts: app.drafts, novel: app.novel, getProjectRoot }).handlers(),
      ...new NovelRpc({
        novel: app.novel,
        project: app.project,
        runGate: app.runGate,
        getProjectRoot,
        publish: this.deps.publish,
      }).handlers(),
      ...new ManuscriptRpc({ manuscript: app.manuscript, getProjectRoot }).handlers(),
      ...new WorkspaceRpc({
        workspace: app.workspace,
        getNewWorkFolder: this.deps.getNewWorkFolder,
        onWorkCreated: this.deps.onWorkCreated,
      }).handlers(),
    };
  }

  private studioHandlers(): StoryboardRpcHandlers {
    const { app, getProjectRoot, parseUri } = this.deps;

    return {
      ...new StudioChatRpc({
        studio: app.studio,
        cards: app.cards,
        logger: app.logger,
        documents: { drafts: app.drafts, project: app.project },
        getProjectRoot,
        getTarget: async (): Promise<StudioTarget> => targetWithoutEditor,
        postProgress: this.publishChatProgress,
      }).handlers(),
      ...new StudioCreateRpc({ studio: app.studio, getProjectRoot }).handlers(),
      ...new StudioProposalRpc({ studio: app.studio, getProjectRoot }).handlers(),
      ...new StudioFollowUpRpc({ repository: app.studio.followUps, getProjectRoot }).handlers(),
      ...new StudioSessionRpc({ repository: app.studio.sessions, getProjectRoot }).handlers(),
      ...new StudioStageRpc({ studio: app.studio, getProjectRoot }).handlers(),
      ...new StudioPendingRpc({ cards: app.cards, getProjectRoot }).handlers(),
      ...new StudioInterviewRpc({
        interviews: app.interviews,
        cards: app.cards,
        getProjectRoot,
        parseUri,
      }).handlers(),
    };
  }

  private readonly publishChatProgress = (stage: StudioChatStage | 'idle'): void => {
    this.deps.publish('studio.chat.progress', { stage });
  };

  private readonly publishStreamChunk = async (requestId: string, delta: string): Promise<void> => {
    this.deps.publish('ai.generateStream.chunk', { requestId, delta });
  };
}
