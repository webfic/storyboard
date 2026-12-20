import {
  draftPath,
  getStoryboardProjectPaths,
  type IProjectRepository,
  type ISceneBreakFormat,
  type ISceneRepository,
  type SceneRosterEntry,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import {
  createDraft,
  parseDraft,
  serializeDraft,
  type StoryUri,
  type Draft,
  type StoryboardProject,
} from '@storyboard/story-format';
import type { DraftHistoryArchiver } from '@storyboard/story-drafts';
import type { IFileSystem } from '@storyboard/story-host';

import type { IUseCase } from '@storyboard/story-model';

import type { SceneInputHasher } from '#app/memory/sceneInputHasher';

export interface SaveDraftEditRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly body: string;
  readonly shouldCreateMissing?: boolean;
}

export type SaveDraftEditResult =
  | { readonly ok: true; readonly kind: 'saved'; readonly archivedAs?: string }
  | { readonly ok: true; readonly kind: 'unchanged' }
  | { readonly ok: false; readonly kind: 'missing' };

export interface SaveDraftEditUseCaseDependencies {
  readonly fileSystem: IFileSystem;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
  readonly scenes: Pick<ISceneRepository, 'find'>;
  readonly project: Pick<IProjectRepository, 'read'>;
  readonly sceneInputHasher: Pick<SceneInputHasher, 'computeCurrent'>;
  readonly sceneBreakFormat: ISceneBreakFormat;
}

export class SaveDraftEditUseCase implements IUseCase<SaveDraftEditRequest, SaveDraftEditResult> {
  public constructor(private readonly dependencies: SaveDraftEditUseCaseDependencies) {}

  public async execute(request: SaveDraftEditRequest): Promise<SaveDraftEditResult> {
    const { fileSystem, draftHistoryArchiver } = this.dependencies;
    const draftUri: StoryUri = draftPath(request.workspaceRoot, request.sceneStem);

    if (!(await fileSystem.exists(draftUri))) {
      return request.shouldCreateMissing === true
        ? await this.writeFirstDraft(request, draftUri)
        : { ok: false, kind: 'missing' };
    }

    const existing: Draft = parseDraft(
      new TextDecoder().decode(await fileSystem.readFile(draftUri)),
    );

    if (existing.body === request.body) {
      return { ok: true, kind: 'unchanged' };
    }

    const archivedAs: string | undefined = await draftHistoryArchiver.archive(
      request.workspaceRoot,
      request.sceneStem,
    );

    await this.write(draftUri, { ...existing, body: request.body });

    return archivedAs === undefined
      ? { ok: true, kind: 'saved' }
      : { ok: true, kind: 'saved', archivedAs };
  }

  private async writeFirstDraft(
    request: SaveDraftEditRequest,
    draftUri: StoryUri,
  ): Promise<SaveDraftEditResult> {
    const isBlank: boolean = request.body.trim().length === 0;
    if (isBlank) {
      return { ok: true, kind: 'unchanged' };
    }

    const { scenes, project, sceneInputHasher, sceneBreakFormat } = this.dependencies;
    const scene: SceneRosterEntry | undefined = await scenes.find(
      request.workspaceRoot,
      request.sceneStem,
    );
    if (scene === undefined) {
      return { ok: false, kind: 'missing' };
    }

    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(request.workspaceRoot);
    const { format }: StoryboardProject = await project.read(paths.projectJson);
    const inputHash: string | undefined = await sceneInputHasher.computeCurrent(
      paths,
      request.sceneStem,
      { format, sceneBreakJoiner: sceneBreakFormat.readJoiner() },
    );
    await this.write(
      draftUri,
      createDraft({
        sceneStem: request.sceneStem,
        format,
        body: request.body,
        ...(inputHash === undefined ? {} : { inputHash }),
      }),
    );

    return { ok: true, kind: 'saved' };
  }

  private async write(draftUri: StoryUri, draft: Draft): Promise<void> {
    await this.dependencies.fileSystem.writeFile(
      draftUri,
      new TextEncoder().encode(serializeDraft(draft)),
    );
  }
}
