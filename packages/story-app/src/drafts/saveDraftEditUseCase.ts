import {
  draftPath,
} from '@storyboard/story-model';
import {
  parseDraft,
  serializeDraft,
  type StoryUri,
  type Draft,
} from '@storyboard/story-format';
import type { DraftHistoryArchiver } from '@storyboard/story-drafts';
import type { IFileSystem } from '@storyboard/story-host';

import type { IUseCase } from '@storyboard/story-model';

export interface SaveDraftEditRequest {
  readonly workspaceRoot: StoryUri;
  readonly sceneStem: string;
  readonly body: string;
}

export type SaveDraftEditResult =
  | { readonly ok: true; readonly kind: 'saved'; readonly archivedAs?: string }
  | { readonly ok: true; readonly kind: 'unchanged' }
  | { readonly ok: false; readonly kind: 'missing' };

export interface SaveDraftEditUseCaseDependencies {
  readonly fileSystem: IFileSystem;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
}

export class SaveDraftEditUseCase implements IUseCase<SaveDraftEditRequest, SaveDraftEditResult> {
  public constructor(private readonly dependencies: SaveDraftEditUseCaseDependencies) {}

  public async execute(request: SaveDraftEditRequest): Promise<SaveDraftEditResult> {
    const { fileSystem, draftHistoryArchiver } = this.dependencies;
    const draftUri: StoryUri = draftPath(request.workspaceRoot, request.sceneStem);

    if (!(await fileSystem.exists(draftUri))) {
      return { ok: false, kind: 'missing' };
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

    await fileSystem.writeFile(
      draftUri,
      new TextEncoder().encode(serializeDraft({ ...existing, body: request.body })),
    );

    return archivedAs === undefined
      ? { ok: true, kind: 'saved' }
      : { ok: true, kind: 'saved', archivedAs };
  }
}
