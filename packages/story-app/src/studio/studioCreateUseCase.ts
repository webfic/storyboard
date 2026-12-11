import type {
  ICardRepository,
} from '@storyboard/story-model';
import type {
  StudioCardSeed,
  StudioCreatableKind,
  UsageAttribution,
} from '@storyboard/story-contracts';
import { createEmptyCard, slugify, type StoryUri } from '@storyboard/story-format';

import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';

import type { IUseCase } from '@storyboard/story-model';
import type { CardIdCollisionPolicy, CreateCardResult, CreateCardUseCase } from '#app/cards/createCardUseCase';
import type { CreateSceneResult, CreateSceneUseCase } from '#app/scenes/createSceneUseCase';
import type { StudioEditResult, StudioEditUseCase } from '#app/studio/studioEditUseCase';

export interface StudioCreateUseCaseDependencies {
  readonly createCard: CreateCardUseCase;
  readonly createScene: CreateSceneUseCase;
  readonly edit: StudioEditUseCase;
  readonly cards: ICardRepository;
  readonly aiGateway: AiGateway;
  readonly logger: IStoryboardLogger;
}

export interface StudioCreateRequest {
  readonly workspaceRoot: StoryUri;
  readonly kind?: StudioCreatableKind;
  readonly slug?: string;
  readonly name?: string;
  readonly description: string;
  readonly shouldPropose: boolean;
  readonly isValidationEnabled: boolean;
  readonly attribution?: UsageAttribution;
  readonly whenSlugIsTaken?: CardIdCollisionPolicy;
  readonly isPreview?: boolean;
  readonly after?: string;
}

export type StudioCreateResult =
  | {
      readonly ok: true;
      readonly kind: 'created';
      readonly elementKind: StudioCreatableKind;
      readonly key: string;
      readonly uri: StoryUri;
      readonly edit: StudioEditResult;
    }
  | { readonly ok: false; readonly kind: 'exists' | 'failed'; readonly message: string };

type CreatedElement =
  | { readonly ok: true; readonly key: string; readonly uri: StoryUri }
  | { readonly ok: false; readonly kind: 'exists' | 'failed'; readonly message: string };

type StudioCreatableCardKind = Exclude<StudioCreatableKind, 'scene'>;

const provisionalCardNames: Readonly<Record<StudioCreatableCardKind, string>> = {
  character: '새 인물',
  background: '새 배경',
};

type CardIdentityHint = Pick<StudioCreateRequest, 'name' | 'slug' | 'whenSlugIsTaken'>;

const noIdentityHint: CardIdentityHint = {};

interface CreationTarget {
  readonly kind: StudioCreatableKind;
  readonly identity: CardIdentityHint;
}

const unreadableKindMessage: string =
  '설명에서 인물인지 배경인지 읽지 못했어요. 이름과 함께 다시 적어 주시겠어요?';

interface CardIdentity {
  readonly slug: string;
  readonly name: string;
  readonly whenSlugIsTaken: CardIdCollisionPolicy;
}

function resolveCardIdentity(
  kind: StudioCreatableCardKind,
  request: StudioCreateRequest,
): CardIdentity {
  const name: string = request.name?.trim() || provisionalCardNames[kind];
  const isSlugGiven: boolean = request.slug !== undefined;

  return {
    slug: request.slug ?? slugify(name) ?? `new-${kind}`,
    name,
    whenSlugIsTaken: request.whenSlugIsTaken ?? (isSlugGiven ? 'refuse' : 'number-it'),
  };
}

export function composeCreationInstruction(description: string): string {
  return `새로 만든 카드입니다. 아래 설명을 읽고 이 카드의 빈 칸을 채워 주세요.\n\n${description.trim()}`;
}

export class StudioCreateUseCase implements IUseCase<StudioCreateRequest, StudioCreateResult> {
  public constructor(private readonly dependencies: StudioCreateUseCaseDependencies) {}

  public async execute(request: StudioCreateRequest): Promise<StudioCreateResult> {
    const target: CreationTarget | undefined = await this.resolveTarget(request);
    if (target === undefined) {
      return { ok: false, kind: 'failed', message: unreadableKindMessage };
    }

    const created: CreatedElement =
      target.kind === 'scene'
        ? await this.createScene(request)
        : await this.createCard(target.kind, request, target.identity);
    if (!created.ok) {
      return created;
    }

    const isPreview: boolean = request.isPreview === true && target.kind !== 'scene';
    const edit: StudioEditResult = await this.dependencies.edit.execute({
      workspaceRoot: request.workspaceRoot,
      entity: { kind: target.kind, key: created.key },
      instruction: composeCreationInstruction(request.description),
      shouldPropose: request.shouldPropose || isPreview,
      ...(isPreview ? { isPreview: true } : {}),
      isValidationEnabled: request.isValidationEnabled,
      ...(request.attribution === undefined ? {} : { attribution: request.attribution }),
    });

    if (isPreview && target.kind !== 'scene') {
      await this.dependencies.cards.remove(request.workspaceRoot, target.kind, created.key);
    }

    return {
      ok: true,
      kind: 'created',
      elementKind: target.kind,
      key: created.key,
      uri: created.uri,
      edit,
    };
  }

  private async resolveTarget(request: StudioCreateRequest): Promise<CreationTarget | undefined> {
    if (request.kind === 'scene') {
      return { kind: 'scene', identity: noIdentityHint };
    }

    const isIdentityGiven: boolean = request.name !== undefined || request.slug !== undefined;
    const isSeedNeeded: boolean = request.kind === undefined || !isIdentityGiven;
    const seed: StudioCardSeed | undefined = isSeedNeeded
      ? await this.readSeedOrGoOnWithoutOne(request)
      : undefined;
    const kind: StudioCreatableCardKind | undefined = request.kind ?? seed?.kind;
    if (kind === undefined) {
      return undefined;
    }

    if (seed === undefined || seed.kind !== kind || isIdentityGiven) {
      return { kind, identity: noIdentityHint };
    }

    return { kind, identity: { name: seed.name, slug: seed.id, whenSlugIsTaken: 'number-it' } };
  }

  private async createScene(request: StudioCreateRequest): Promise<CreatedElement> {
    const result: CreateSceneResult = await this.dependencies.createScene.execute({
      workspaceRoot: request.workspaceRoot,
      ...(request.slug === undefined ? {} : { slug: request.slug }),
      ...(request.after === undefined ? {} : { after: request.after }),
    });
    if (result.ok) {
      return { ok: true, key: result.stem, uri: result.uri };
    }

    return {
      ok: false,
      kind: result.kind === 'exists' ? 'exists' : 'failed',
      message: result.message,
    };
  }

  private async createCard(
    kind: StudioCreatableCardKind,
    request: StudioCreateRequest,
    hint: CardIdentityHint,
  ): Promise<CreatedElement> {
    const cardType: 'character' | 'location' = kind === 'character' ? 'character' : 'location';
    const identity: CardIdentity = resolveCardIdentity(kind, { ...request, ...hint });
    const result: CreateCardResult = await this.dependencies.createCard.execute({
      workspaceRoot: request.workspaceRoot,
      cardType,
      id: identity.slug,
      whenIdIsTaken: identity.whenSlugIsTaken,
      buildCard: (id) => createEmptyCard(cardType, id, identity.name),
    });

    return result.ok
      ? { ok: true, key: result.id, uri: result.uri }
      : { ok: false, kind: 'exists', message: `이미 있는 카드입니다: ${result.id}` };
  }

  private async readSeedOrGoOnWithoutOne(
    request: StudioCreateRequest,
  ): Promise<StudioCardSeed | undefined> {
    if (request.description.trim().length === 0) {
      return undefined;
    }

    const { aiGateway, logger } = this.dependencies;
    try {
      return await aiGateway.createService(request.workspaceRoot).extractStudioCardSeed(
        request.description,
        {
          providerId: aiGateway.getTaskProvider('studioAgent'),
          ...(request.attribution === undefined ? {} : { attribution: request.attribution }),
        },
      );
    } catch (error) {
      logger.warn(`설명에서 카드 종류와 이름을 읽지 못했습니다: ${String(error)}`);
      return undefined;
    }
  }
}
