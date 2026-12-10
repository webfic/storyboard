import { randomUUID } from 'node:crypto';

import {
  serializeStudioSession,
  studioSessionVersion,
  type StudioSession,
  removeCardFromLines,
  type CardLineRemoval,
  type Statement,
  type StoryUri,
} from '@storyboard/story-model';

import type { IUseCase } from '@storyboard/story-model';
import type { ISessionStore, IWorkspaceStores } from '@storyboard/story-cache';
import type { ElementBundle } from '#cards/stores/elementBundleRepository';
import type { CardBundleKind, CardRoster, ICardRepository } from '#cards/ports/cardRepositories';
import type {
  CardReferenceRemoval,
  CardRemovalLine,
  ICardReferenceHolder,
  PlannedWrite,
} from '#cards/ports/cardReferenceHolder';

export interface RemoveCardUseCaseDependencies {
  readonly cards: ICardRepository;
  readonly referenceHolders: readonly ICardReferenceHolder[];
  readonly workspaceStores: IWorkspaceStores;
}

export interface RemoveCardRequest {
  readonly workspaceRoot: StoryUri;
  readonly slug: string;
  readonly shouldForce: boolean;
  readonly isPreview?: boolean;
}

export interface CardRemovalPlan {
  readonly path: string;
  readonly cardId: string;
  readonly referencingPaths: readonly string[];
  readonly droppedLines: readonly CardRemovalLine[];
}

export type RemoveCardResult =
  | { readonly ok: true; readonly kind: 'removed' | 'previewed'; readonly plan: CardRemovalPlan }
  | {
      readonly ok: false;
      readonly kind: 'referenced';
      readonly plan: CardRemovalPlan;
      readonly message: string;
    }
  | { readonly ok: false; readonly kind: 'missing' | 'not-a-card'; readonly message: string };

interface RemovalWork {
  readonly referencingPaths: string[];
  readonly droppedLines: CardRemovalLine[];
  readonly writes: PlannedWrite[];
}

export function describeRemoval(plan: CardRemovalPlan): string {
  const dropped: readonly string[] = plan.droppedLines.map((line) => `- ${line.path}: ${line.value}`);

  return [
    `${plan.path} 를 지웠습니다. 함께 고친 곳 ${plan.referencingPaths.length}곳.`,
    ...(dropped.length === 0 ? [] : ['함께 지운 줄:', ...dropped]),
  ].join('\n');
}

const removableKinds: readonly string[] = ['character', 'background', 'narrator'];

function isRemovableKind(kind: string): kind is CardBundleKind {
  return removableKinds.includes(kind);
}

export class RemoveCardUseCase implements IUseCase<RemoveCardRequest, RemoveCardResult> {
  public constructor(private readonly dependencies: RemoveCardUseCaseDependencies) {}

  public async execute(request: RemoveCardRequest): Promise<RemoveCardResult> {
    const root: StoryUri = request.workspaceRoot;
    const bundle: ElementBundle | undefined = await this.dependencies.cards.findBundleBySlug(
      root,
      request.slug,
    );
    if (bundle === undefined) {
      return { ok: false, kind: 'missing', message: `카드가 없습니다: ${request.slug}` };
    }
    const kind: string = bundle.header.kind;
    if (!isRemovableKind(kind)) {
      return { ok: false, kind: 'not-a-card', message: `카드가 아닙니다: ${request.slug}` };
    }

    const work: RemovalWork = await this.planRemoval(root, bundle);
    const plan: CardRemovalPlan = {
      path: bundle.path,
      cardId: bundle.header.id,
      referencingPaths: work.referencingPaths,
      droppedLines: work.droppedLines,
    };
    if (request.isPreview === true) {
      return { ok: true, kind: 'previewed', plan };
    }

    const isReferenced: boolean = work.referencingPaths.length > 0;
    if (isReferenced && !request.shouldForce) {
      return {
        ok: false,
        kind: 'referenced',
        plan,
        message: `${request.slug} 를 가리키는 곳이 ${work.referencingPaths.length}곳 있습니다. 함께 정리하려면 --force 를 주세요.`,
      };
    }

    for (const write of work.writes) {
      await write();
    }
    await this.dependencies.cards.remove(root, kind, bundle.header.slug);
    await this.recordRemoval(root, kind, bundle.header.slug, plan);
    return { ok: true, kind: 'removed', plan };
  }

  private async recordRemoval(
    root: StoryUri,
    kind: CardBundleKind,
    slug: string,
    plan: CardRemovalPlan,
  ): Promise<void> {
    const removedAt: string = new Date().toISOString();
    const session: StudioSession = {
      version: studioSessionVersion,
      id: randomUUID(),
      entity: { kind, key: slug },
      createdAt: removedAt,
      updatedAt: removedAt,
      title: `${slug} 삭제`,
      hasAppliedChanges: true,
      turns: [{ id: randomUUID(), role: 'assistant', kind: 'say', message: describeRemoval(plan) }],
    };

    const sessions: ISessionStore = await this.dependencies.workspaceStores.openSessions(root);
    sessions.save({
      id: session.id,
      kind: 'studio',
      elementId: plan.cardId,
      openedAt: removedAt,
      pendingCount: 0,
      data: JSON.parse(serializeStudioSession(session)),
    });
  }

  private async planRemoval(root: StoryUri, removed: ElementBundle): Promise<RemovalWork> {
    const work: RemovalWork = { referencingPaths: [], droppedLines: [], writes: [] };
    const cardId: string = removed.header.id;
    const roster: CardRoster = await this.dependencies.cards.loadRoster(root);

    for (const bundle of roster.bundles.filter((item) => item.header.id !== cardId)) {
      this.planCardBundle(root, bundle, cardId, work);
    }

    for (const holder of this.dependencies.referenceHolders) {
      const removal: CardReferenceRemoval = await holder.planCardRemoval(root, cardId);
      work.referencingPaths.push(...removal.referencingPaths);
      work.droppedLines.push(...removal.droppedLines);
      work.writes.push(...removal.writes);
    }

    return work;
  }

  private planCardBundle(
    root: StoryUri,
    bundle: ElementBundle,
    cardId: string,
    work: RemovalWork,
  ): void {
    const removal: CardLineRemoval<Statement> = removeCardFromLines(bundle.statements, cardId, {
      shouldDropAboutLines: true,
    });
    const header: ElementBundle['header'] = bundle.header;
    const isFocal: boolean = 'focal' in header && header.focal === cardId;
    if (!removal.hasChanged && !isFocal) {
      return;
    }

    const { focal: _focal, ...headerWithoutFocal } = header as ElementBundle['header'] & {
      readonly focal?: string;
    };
    work.referencingPaths.push(bundle.path);
    work.droppedLines.push(...removal.dropped.map((line) => ({ path: bundle.path, value: line.value })));
    work.writes.push(() =>
      this.dependencies.cards.rewriteBundle(root, bundle, {
        header: isFocal ? (headerWithoutFocal as ElementBundle['header']) : header,
        statements: removal.lines,
      }),
    );
  }
}
