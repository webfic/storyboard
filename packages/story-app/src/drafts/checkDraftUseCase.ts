import type { AiGateway } from '@storyboard/story-ai';
import type { SceneContextReader } from '#app/memory/sceneContextReader';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ContinuityIssue, GrammarIssue } from '@storyboard/story-ai';
import {
  analyzeSlop,
  getStoryboardProjectPaths,
  type ISceneRepository,
  sceneContextPaths,
  scenePath,
  type SlopFinding,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import type {
  UsageAttribution,
} from '@storyboard/story-contracts';
import {
  formatBibleFactLines,
  formatCharacterProfileLines,
  type NarrativeContext,
  type SceneContext,
  type SceneContextWorkspacePaths,
  type SceneFile,
  type StoryUri,
} from '@storyboard/story-format';

import { runUseCase, type IUseCase, type UseCaseFailure } from '@storyboard/story-model';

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
  readonly scenes: ISceneRepository;
  readonly sceneContext: SceneContextReader;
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
    const { scenes, sceneContext } = this.dependencies;
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const scene: SceneFile = await scenes.readByUri(scenePath(workspaceRoot, sceneStem));
    const contextPaths: SceneContextWorkspacePaths = sceneContextPaths(paths);
    const context: SceneContext = await sceneContext.build(contextPaths, scene);
    const narrative: NarrativeContext = await sceneContext.buildNarrative(contextPaths, context);

    return [
      ...formatBibleFactLines(context, narrative.bibleFacts),
      ...context.characters.flatMap(formatCharacterProfileLines),
    ];
  }
}
