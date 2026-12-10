import type { IStoryboardLogger } from '@storyboard/story-host';
import type { StoryUri } from '@storyboard/story-model';
import type { ForeshadowingChapter } from '#manuscript/rules/foreshadowingTracker';
import { runUseCase, type IUseCase } from '@storyboard/story-model';
import { assembleManuscript, type AssembledManuscript } from '@storyboard/story-model';
import {
  buildForeshadowingMarkdown,
  collectForeshadowing,
  countForeshadowing,
} from '#manuscript/rules/foreshadowingTracker';
import type { IManuscriptAssemblyRepository } from '#manuscript/ports/manuscriptRepositories';
import type { ManuscriptAssemblySource } from '@storyboard/story-memory';

export interface AssembleManuscriptUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly manuscriptAssembly: IManuscriptAssemblyRepository;
}

export type AssembleManuscriptResult =
  | { readonly kind: 'missing_drafts'; readonly ok: false }
  | { readonly kind: 'missing_outline'; readonly ok: false }
  | { readonly kind: 'failed'; readonly message: string; readonly ok: false }
  | {
      readonly kind: 'assembled';
      readonly ok: true;
      readonly result: {
        readonly chapterCount: number;
        readonly extraCount: number;
        readonly foreshadowingCount: number;
        readonly includedCount: number;
        readonly missingCount: number;
        readonly volumeUri: StoryUri;
      };
    };

export interface AssembleManuscriptRequest {
  readonly workspaceRoot: StoryUri;
}

export class AssembleManuscriptUseCase implements IUseCase<
  AssembleManuscriptRequest,
  AssembleManuscriptResult
> {
  public constructor(private readonly dependencies: AssembleManuscriptUseCaseDependencies) {}

  public async execute(request: AssembleManuscriptRequest): Promise<AssembleManuscriptResult> {
    const { workspaceRoot } = request;
    const { logger, manuscriptAssembly } = this.dependencies;

    return await runUseCase<AssembleManuscriptResult>(
      logger,
      'Assemble manuscript failed',
      async () => {
        if (!(await manuscriptAssembly.hasChapterPlan(workspaceRoot))) {
          return { kind: 'missing_outline', ok: false };
        }

        const source: ManuscriptAssemblySource = await manuscriptAssembly.loadAssemblySource(
          workspaceRoot,
          logger,
        );
        if (source.draftsByOrder.size === 0) {
          return { kind: 'missing_drafts', ok: false };
        }

        const manuscript: AssembledManuscript = assembleManuscript({
          draftsByOrder: source.draftsByOrder,
          plan: source.plan,
          projectName: source.projectName,
        });
        const foreshadowing: ForeshadowingChapter[] = collectForeshadowing(source.plan);
        const volumeUri: StoryUri = await manuscriptAssembly.saveAssembly(
          workspaceRoot,
          manuscript,
          buildForeshadowingMarkdown(source.projectName, foreshadowing),
        );

        return {
          kind: 'assembled',
          ok: true,
          result: {
            chapterCount: manuscript.chapters.length,
            extraCount: manuscript.extraCount,
            foreshadowingCount: countForeshadowing(foreshadowing),
            includedCount: manuscript.includedCount,
            missingCount: manuscript.missingCount,
            volumeUri,
          },
        };
      },
    );
  }
}
