import { SceneContextReader } from '#engine/persistence/sceneContextReader';
import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { ChapterSummaryLedger } from '#engine/persistence/cache/chapterSummaryLedger';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';
import type { ContinuityIssue, GrammarIssue } from '@storyboard/story-ai';
import {
  analyzeSlop,
  formatBibleFactLines,
  formatCharacterProfileLines,
  getStoryboardProjectPaths,
  sceneContextPaths,
  scenePath,
  type NarrativeContext,
  type SceneContext,
  type SceneContextWorkspacePaths,
  type SceneFile,
  type SlopFinding,
  type StoryboardProjectPaths,
  type StoryUri,
  type UsageAttribution,
} from '@storyboard/story-model';

import { runUseCase, type IUseCase, type UseCaseFailure } from '#engine/application/useCase';

export type DraftCheckKind = 'grammar' | 'continuity' | 'consistency' | 'slop';

export const draftCheckKinds: readonly [DraftCheckKind, ...DraftCheckKind[]] = [
  'grammar',
  'continuity',
  'consistency',
  'slop',
];

export interface CheckDraftRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly kind: DraftCheckKind;
  readonly text: string;
}

export type CheckDraftResult =
  | { readonly ok: true; readonly kind: 'grammar'; readonly issues: readonly GrammarIssue[] }
  | {
      readonly ok: true;
      readonly kind: 'continuity';
      readonly issues: readonly ContinuityIssue[];
      readonly hasFacts: boolean;
    }
  | { readonly ok: true; readonly kind: 'consistency'; readonly issues: readonly ContinuityIssue[] }
  | { readonly ok: true; readonly kind: 'slop'; readonly findings: readonly SlopFinding[] }
  | UseCaseFailure;

export interface CheckDraftUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly summaries: ChapterSummaryLedger;
  readonly aiGateway: AiGateway;
}

export class CheckDraftUseCase implements IUseCase<CheckDraftRequest, CheckDraftResult> {
  public constructor(private readonly dependencies: CheckDraftUseCaseDependencies) {}

  public async execute(request: CheckDraftRequest): Promise<CheckDraftResult> {
    return await runUseCase<CheckDraftResult>(
      this.dependencies.logger,
      `Draft ${request.kind} check failed`,
      () => this.check(request),
    );
  }

  private async check(request: CheckDraftRequest): Promise<CheckDraftResult> {
    const { aiGateway } = this.dependencies;
    const attribution: UsageAttribution = { primary: { kind: 'scene', id: request.sceneStem } };

    switch (request.kind) {
      case 'slop':
        return { ok: true, kind: 'slop', findings: analyzeSlop(request.text) };

      case 'grammar': {
        const issues: GrammarIssue[] = await aiGateway
          .createService(request.workspaceRoot)
          .checkGrammar(request.text, {
            providerId: aiGateway.getTaskProvider('grammarCheck'),
            attribution,
          });
        return { ok: true, kind: 'grammar', issues };
      }

      case 'continuity': {
        const factLines: readonly string[] = await this.loadCanonFactLines(
          request.workspaceRoot,
          request.sceneStem,
        );

        if (factLines.length === 0) {
          return { ok: true, kind: 'continuity', issues: [], hasFacts: false };
        }

        const issues: ContinuityIssue[] = await aiGateway
          .createService(request.workspaceRoot)
          .checkContinuity(request.text, factLines, {
            providerId: aiGateway.getTaskProvider('continuityCheck'),
            attribution,
          });
        return { ok: true, kind: 'continuity', issues, hasFacts: true };
      }

      case 'consistency': {
        const factLines: readonly string[] = await this.loadCanonFactLines(
          request.workspaceRoot,
          request.sceneStem,
        );
        const issues: ContinuityIssue[] = await aiGateway
          .createService(request.workspaceRoot)
          .checkConsistency(request.text, factLines, {
            providerId: aiGateway.getTaskProvider('draftConsistency'),
            attribution,
          });
        return { ok: true, kind: 'consistency', issues };
      }
    }
  }

  private async loadCanonFactLines(
    workspaceRoot: StoryUri,
    sceneStem: string,
  ): Promise<readonly string[]> {
    const { fileSystem, cards, scenes, summaries } = this.dependencies;
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const scene: SceneFile = await scenes.readByUri(scenePath(workspaceRoot, sceneStem));
    const contextPaths: SceneContextWorkspacePaths = sceneContextPaths(paths);
    const context: SceneContext = await new SceneContextReader(fileSystem, cards, scenes, summaries).build(
      contextPaths,
      scene,
    );
    const narrative: NarrativeContext = await new SceneContextReader(fileSystem, cards, scenes, summaries).buildNarrative(
      contextPaths,
      context,
    );

    return [
      ...formatBibleFactLines(context, narrative.bibleFacts),
      ...context.characters.flatMap(formatCharacterProfileLines),
    ];
  }
}
