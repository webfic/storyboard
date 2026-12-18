import type { StudioDocumentManagers } from '#rpc-host/studioToolResolver';

import type { StudioChatRequest, StudioChatStage } from '@storyboard/story-app';
import type { CardManager } from '@storyboard/story-app';
import type { StudioManager } from '@storyboard/story-app';
import type { StoryUri } from '@storyboard/story-format';

import type { StudioEntityContext, StudioSceneFocus } from '@storyboard/story-app';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';
import { StudioCardInvokeResolver } from '#rpc-host/studioCardToolResolver';
import { StudioInvokeResolver } from '#rpc-host/studioToolResolver';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StudioChatTurn, StudioEntity, StudioTarget } from '@storyboard/story-contracts';

export interface StudioChatRpcHandlersDependencies {
  readonly studio: Pick<StudioManager, 'chat' | 'context' | 'auditCard'>;
  readonly cards: Pick<CardManager, 'collectProposals' | 'read'>;
  readonly logger: IStoryboardLogger;
  readonly documents: StudioDocumentManagers;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly getTarget: () => Promise<StudioTarget>;
  readonly postProgress: (stage: StudioChatStage | 'idle') => void;
}

export class StudioChatRpc {
  public constructor(private readonly deps: StudioChatRpcHandlersDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    let generation: number = 0;

    return {
      'studio.chat.send': async (
        payload,
      ): Promise<StoryboardResponsePayload<'studio.chat.send'>> => {
        const root: StoryUri | undefined = await this.deps.getProjectRoot();

        if (!root) {
          return { turns: [sayTurn('Storyboard 프로젝트를 먼저 열어 주세요.')] };
        }

        const target: StudioTarget = await this.deps.getTarget();
        const entityContext: StudioEntityContext | undefined =
          await this.deps.studio.context.readEntityContext(
            root,
            payload.entity,
            sceneFocusOf(target),
          );

        if (!entityContext) {
          return { turns: [sayTurn(missingEntityMessage(payload.entity))] };
        }

        const startedGeneration: number = generation;

        try {
          const turns: readonly StudioChatTurn[] = await this.deps.studio.chat({
            workspaceRoot: root,
            entityContext,
            history: payload.history,
            instruction: payload.instruction,
            hasSelection: false,
            ...(payload.tool === undefined ? {} : { pinnedTool: payload.tool }),
            ...usageAttributionFor(payload.entity),
            resolveLookup: (requests) => this.deps.studio.context.resolveLookups(root, requests),
            ...this.toolResolverFor(root, payload.entity, entityContext),
            resolveFollowUps: (followUps) =>
              this.deps.studio.context.resolveFollowUps(root, followUps),
            createTurnId: () => crypto.randomUUID(),
            onStage: this.deps.postProgress,
          });

          return { turns: generation === startedGeneration ? [...turns] : [] };
        } finally {
          this.deps.postProgress('idle');
        }
      },

      'studio.chat.cancel': async (): Promise<StoryboardResponsePayload<'studio.chat.cancel'>> => {
        generation += 1;
        this.deps.postProgress('idle');
        return {};
      },
    };
  }

  private toolResolverFor(
    root: StoryUri,
    entity: StudioEntity,
    entityContext: StudioEntityContext,
  ): Pick<StudioChatRequest, 'resolveInvoke'> {
    if (entityContext.baseline === undefined || entityContext.targetUri === undefined) {
      return {};
    }

    if (entityContext.patchTarget === 'draft') {
      return {
        resolveInvoke: new StudioInvokeResolver(
          {
            logger: this.deps.logger,
            documents: this.deps.documents,
          },
          {
            workspaceRoot: root,
            sceneStem: entity.key,
            baseline: entityContext.baseline,
          },
        ).resolve,
      };
    }

    return {
      resolveInvoke: new StudioCardInvokeResolver(
        {
          studio: this.deps.studio,
          cards: this.deps.cards,
          logger: this.deps.logger,
        },
        {
          workspaceRoot: root,
          entity,
          entityLabel: entityContext.entityLabel,
          context: entityContext.context,
          baseline: entityContext.baseline,
        },
      ).resolve,
    };
  }
}

function usageAttributionFor(entity: StudioEntity): Pick<StudioChatRequest, 'attribution'> {
  if (entity.kind === 'project') {
    return {};
  }

  return { attribution: { primary: { kind: entity.kind, id: entity.key } } };
}

function sceneFocusOf(target: StudioTarget): StudioSceneFocus {
  return target.kind === 'scene' ? 'card' : 'draft';
}

function sayTurn(message: string): StudioChatTurn {
  return { id: crypto.randomUUID(), role: 'assistant', kind: 'say', message };
}

function missingEntityMessage(entity: StudioEntity): string {
  return entity.kind === 'scene'
    ? `scene/${entity.key}.card 를 찾을 수 없어요.`
    : `${entity.kind}/${entity.key}.card 를 찾을 수 없어요.`;
}
