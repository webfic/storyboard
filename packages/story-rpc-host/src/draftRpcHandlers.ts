import type {
  ChapterGroup,
  CheckDraftResult,
  DraftManager,
  DraftReading,
  NovelManager,
  SaveDraftEditResult,
} from '@storyboard/story-app';
import type { StoryUri } from '@storyboard/story-format';
import type {
  DraftFinding,
  StoryboardRequestPayload,
  StoryboardResponsePayload,
} from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface DraftRpcDependencies {
  readonly drafts: Pick<DraftManager, 'readDraft' | 'saveEdit' | 'check' | 'completeInline'>;
  readonly novel: Pick<NovelManager, 'listChapters'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
}

export class DraftRpc {
  private static readonly MISSING_PROJECT_MESSAGE: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';

  public constructor(private readonly deps: DraftRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'drafts.read': this.read,
      'drafts.save': this.save,
      'drafts.check': this.check,
      'drafts.complete': this.complete,
      'scenes.chapters': this.chapters,
    };
  }

  private readonly read = async (
    payload: StoryboardRequestPayload<'drafts.read'>,
  ): Promise<StoryboardResponsePayload<'drafts.read'>> => {
    const reading: DraftReading | undefined = await this.deps.drafts.readDraft(
      await this.requireRoot(),
      payload.sceneStem,
    );
    if (reading === undefined) {
      return { exists: false, body: '', warnings: [] };
    }

    const { draft } = reading;
    return {
      exists: true,
      body: draft.body,
      generatedAt: draft.generatedAt,
      ...(draft.model === undefined ? {} : { model: draft.model }),
      warnings: [...(draft.warnings ?? [])],
    };
  };

  private readonly save = async (
    payload: StoryboardRequestPayload<'drafts.save'>,
  ): Promise<StoryboardResponsePayload<'drafts.save'>> => {
    const saved: SaveDraftEditResult = await this.deps.drafts.saveEdit({
      workspaceRoot: await this.requireRoot(),
      sceneStem: payload.sceneStem,
      body: payload.body,
      shouldCreateMissing: true,
    });
    return { status: saved.kind };
  };

  private readonly check = async (
    payload: StoryboardRequestPayload<'drafts.check'>,
  ): Promise<StoryboardResponsePayload<'drafts.check'>> => {
    const checked: CheckDraftResult = await this.deps.drafts.check({
      workspaceRoot: await this.requireRoot(),
      sceneStem: payload.sceneStem,
      kind: payload.kind,
      text: payload.text,
    });
    if (!checked.ok) {
      throw new Error(checked.message);
    }

    return { findings: DraftRpc.findingsOf(checked) };
  };

  private readonly complete = async (
    payload: StoryboardRequestPayload<'drafts.complete'>,
  ): Promise<StoryboardResponsePayload<'drafts.complete'>> => {
    const text: string = await this.deps.drafts.completeInline({
      workspaceRoot: await this.requireRoot(),
      sceneStem: payload.sceneStem,
      prefix: payload.prefix,
      context: {},
    });
    return { text };
  };

  private readonly chapters = async (): Promise<StoryboardResponsePayload<'scenes.chapters'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    if (root === undefined) {
      return { chapters: [] };
    }

    const chapters: readonly ChapterGroup[] = await this.deps.novel.listChapters(root);
    return { chapters: chapters.map(({ title, stems }) => ({ title, stems: [...stems] })) };
  };

  private async requireRoot(): Promise<StoryUri> {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    if (root === undefined) {
      throw new Error(DraftRpc.MISSING_PROJECT_MESSAGE);
    }
    return root;
  }

  public static findingsOf(checked: Extract<CheckDraftResult, { readonly ok: true }>): DraftFinding[] {
    switch (checked.kind) {
      case 'grammar':
        return checked.issues.map((issue) => ({
          start: issue.start,
          end: issue.end,
          kind: 'grammar',
          message: issue.reason,
          severity: 'warning',
          suggestion: issue.suggestion,
        }));
      case 'continuity':
      case 'consistency':
        return checked.issues.map((issue) => ({
          start: issue.start,
          end: issue.end,
          kind: checked.kind,
          message: issue.reason,
          severity: issue.severity === 'high' ? 'error' : 'warning',
        }));
      case 'slop':
        return checked.findings.map((finding) => ({
          start: finding.start,
          end: finding.end,
          kind: 'slop',
          message: finding.message,
          severity: finding.severity,
        }));
    }
  }
}
