import type { AiGateway } from '@storyboard/story-ai';
import type { IFileSystem } from '@storyboard/story-host';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  IProjectRepository,
  StoryboardProjectPaths,
} from '@storyboard/story-model';
import {
  type Draft,
  type StoryboardProject,
  type StoryUri,
  createDraft,
  parseDraft,
  readDraftFile,
  writeDraftFile,
} from '@storyboard/story-format';
import { failedResult, type IUseCase } from '@storyboard/story-model';
import {
  draftPath,
  getStoryboardProjectPaths,
} from '@storyboard/story-model';
import type { TaskAiConfigResolved } from '@storyboard/story-settings';

export type ApplyDraftFormatRequest = {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly onSaving?: () => void;
  readonly shouldCancel?: () => boolean;
};

export type ApplyDraftFormatResult =
  | { readonly kind: 'formatted'; readonly ok: true; readonly draftUri: StoryUri }
  | { readonly kind: 'cancelled'; readonly ok: false }
  | { readonly kind: 'project_unreadable'; readonly ok: false }
  | { readonly kind: 'draft_missing'; readonly ok: false }
  | { readonly kind: 'draft_invalid'; readonly ok: false }
  | { readonly kind: 'failed'; readonly message: string; readonly ok: false };

type DraftFormatSourcesResult =
  | { readonly ok: false; readonly result: ApplyDraftFormatResult }
  | { readonly ok: true; readonly project: StoryboardProject; readonly existing: Draft };

export interface ApplyDraftFormatUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly generator: string;
  readonly aiGateway: AiGateway;
  readonly project: IProjectRepository;
}

export class ApplyDraftFormatUseCase implements IUseCase<
  ApplyDraftFormatRequest,
  ApplyDraftFormatResult
> {
  public constructor(private readonly dependencies: ApplyDraftFormatUseCaseDependencies) {}

  public async execute(request: ApplyDraftFormatRequest): Promise<ApplyDraftFormatResult> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(request.workspaceRoot);
    const draftUri: StoryUri = draftPath(request.workspaceRoot, request.sceneStem);

    const sources: DraftFormatSourcesResult = await this.loadFormatSources(paths, draftUri);
    if (!sources.ok) {
      return sources.result;
    }

    try {
      return await this.formatAndWriteDraft(request, draftUri, sources.project, sources.existing);
    } catch (error) {
      this.dependencies.logger.error('Apply draft format failed', error);
      return failedResult(error);
    }
  }

  private async loadFormatSources(
    paths: StoryboardProjectPaths,
    draftUri: StoryUri,
  ): Promise<DraftFormatSourcesResult> {
    const { logger, fileSystem } = this.dependencies;
    let project: StoryboardProject;
    try {
      project = await this.dependencies.project.read(paths.projectJson);
    } catch (error) {
      logger.error('Failed to read project.json', error);
      return { ok: false, result: { kind: 'project_unreadable', ok: false } };
    }

    let rawDraft: string;
    try {
      rawDraft = await readDraftFile(draftUri, fileSystem);
    } catch {
      return { ok: false, result: { kind: 'draft_missing', ok: false } };
    }

    try {
      return { ok: true, project, existing: parseDraft(rawDraft) };
    } catch (error) {
      logger.error('Failed to parse draft', error);
      return { ok: false, result: { kind: 'draft_invalid', ok: false } };
    }
  }

  private async formatAndWriteDraft(
    request: ApplyDraftFormatRequest,
    draftUri: StoryUri,
    project: StoryboardProject,
    existing: Draft,
  ): Promise<ApplyDraftFormatResult> {
    if (request.shouldCancel?.()) {
      return { kind: 'cancelled', ok: false };
    }

    const { aiGateway, fileSystem } = this.dependencies;
    const formattedBody: string = await aiGateway
      .createService(request.workspaceRoot)
      .applyGenreFormat(existing.body, project.format, {
        providerId: aiGateway.getTaskProvider('sceneDraft'),
        attribution: { primary: { kind: 'scene', id: request.sceneStem } },
      });

    if (request.shouldCancel?.()) {
      return { kind: 'cancelled', ok: false };
    }

    const draft: Draft = this.createFormattedDraft(existing, project, formattedBody);

    request.onSaving?.();
    await writeDraftFile(draftUri, fileSystem, draft);

    return { kind: 'formatted', ok: true, draftUri };
  }

  private createFormattedDraft(
    existing: Draft,
    project: StoryboardProject,
    formattedBody: string,
  ): Draft {
    const sceneDraftConfig: TaskAiConfigResolved =
      this.dependencies.aiGateway.getTaskAiConfig('sceneDraft');

    return createDraft({
      sceneStem: existing.sceneStem,
      format: project.format,
      body: formattedBody,
      generatedAt: existing.generatedAt,
      inputHash: existing.inputHash,
      generator: this.dependencies.generator,
      providerId: sceneDraftConfig.providerId,
      model: sceneDraftConfig.model,
    });
  }
}
