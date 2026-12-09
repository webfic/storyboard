import type {
  AssembleManuscriptRequest,
  AssembleManuscriptResult,
  AssembleManuscriptUseCase,
} from '#manuscript/useCases/assembleManuscriptUseCase';
import type {
  ExportManuscriptResult,
  ExportManuscriptUseCase,
  LoadExportSourceResult,
} from '#manuscript/useCases/exportManuscriptUseCase';
import type {
  ReviewManuscriptRequest,
  ReviewManuscriptResult,
  ReviewManuscriptUseCase,
} from '#manuscript/useCases/reviewManuscriptUseCase';
import type { RevisionPlanRecorder, StoredRevisionPlan } from '@storyboard/story-drafts';
import type { ManuscriptExportFormat, StoryUri } from '@storyboard/story-model';

export interface ManuscriptManagerDependencies {
  readonly assembleManuscriptUseCase: AssembleManuscriptUseCase;
  readonly reviewManuscriptUseCase: ReviewManuscriptUseCase;
  readonly exportManuscriptUseCase: ExportManuscriptUseCase;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
}

export class ManuscriptManager {
  public constructor(private readonly deps: ManuscriptManagerDependencies) {}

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
}
