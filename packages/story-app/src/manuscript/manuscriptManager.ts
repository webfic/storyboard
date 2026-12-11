import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ManuscriptAssemblyRepository } from '#app/manuscript/manuscriptAssemblyRepository';
import {
  type AssembleManuscriptRequest,
  type AssembleManuscriptResult,
  AssembleManuscriptUseCase,
} from '#app/manuscript/assembleManuscriptUseCase';
import {
  type ExportManuscriptResult,
  ExportManuscriptUseCase,
  type LoadExportSourceResult,
} from '#app/manuscript/exportManuscriptUseCase';
import {
  type ReviewManuscriptRequest,
  type ReviewManuscriptResult,
  ReviewManuscriptUseCase,
} from '#app/manuscript/reviewManuscriptUseCase';
import type { RevisionPlanRecorder, StoredRevisionPlan } from '@storyboard/story-drafts';
import type { ManuscriptExportFormat } from '@storyboard/story-model';
import type { StoryUri } from '@storyboard/story-format';

export interface ManuscriptManagerDependencies {
  readonly assembly: ManuscriptAssemblyRepository;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
}

export interface ManuscriptManagerParts {
  readonly assembleManuscriptUseCase: AssembleManuscriptUseCase;
  readonly reviewManuscriptUseCase: ReviewManuscriptUseCase;
  readonly exportManuscriptUseCase: ExportManuscriptUseCase;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
}

export class ManuscriptManager {
  private readonly deps: ManuscriptManagerParts;

  public constructor(dependencies: ManuscriptManagerDependencies) {
    this.deps = this.buildParts(dependencies);
  }

  public get assembler(): AssembleManuscriptUseCase {
    return this.deps.assembleManuscriptUseCase;
  }

  public assemble(request: AssembleManuscriptRequest): Promise<AssembleManuscriptResult> {
    return this.deps.assembleManuscriptUseCase.execute(request);
  }

  public review(request: ReviewManuscriptRequest): Promise<ReviewManuscriptResult> {
    return this.deps.reviewManuscriptUseCase.execute(request);
  }

  public readRevisionPlan(workspaceRoot: StoryUri): Promise<StoredRevisionPlan | undefined> {
    return this.deps.revisionPlanRecorder.readLatest(workspaceRoot);
  }

  public loadExportSource(workspaceRoot: StoryUri): Promise<LoadExportSourceResult> {
    return this.deps.exportManuscriptUseCase.loadSource(workspaceRoot);
  }

  public writeExport(
    targetUri: StoryUri,
    markdown: string,
    format: ManuscriptExportFormat,
  ): Promise<ExportManuscriptResult> {
    return this.deps.exportManuscriptUseCase.writeExport(targetUri, markdown, format);
  }

  private buildParts(dependencies: ManuscriptManagerDependencies): ManuscriptManagerParts {
    const { assembly, logger, aiGateway } = dependencies;

    return {
      assembleManuscriptUseCase: new AssembleManuscriptUseCase({
        logger,
        manuscriptAssembly: assembly,
      }),
      reviewManuscriptUseCase: new ReviewManuscriptUseCase({
        logger,
        aiGateway,
        manuscriptReview: assembly,
      }),
      exportManuscriptUseCase: new ExportManuscriptUseCase({ manuscriptExport: assembly }),
      revisionPlanRecorder: dependencies.revisionPlanRecorder,
    };
  }
}
