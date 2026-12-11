import type {
  AugmentDraftResult,
  CheckDraftResult,
  CondenseDraftResult,
  DraftManager,
  ExpandDraftResult,
} from '@storyboard/story-app';
import {
  type ProjectManager,
  type ContinuityIssue,
  type GrammarIssue,
} from '@storyboard/story-app';
import type * as vscode from 'vscode';

import type { StudioAgentInvokeRequest, StudioAgentToolSpan } from '@storyboard/story-contracts';
import {
  type ProjectFormat,
  type StoryboardProject,
  extractDraftBody,
} from '@storyboard/story-format';
import { scenePath } from '@storyboard/story-model';

import type { IStoryboardLogger } from '@storyboard/story-host';
import type { StudioToolDiagnostics } from '@/presentation/providers/studioToolDiagnostics';

export interface StudioInvokeResolverDependencies {
  readonly logger: IStoryboardLogger;
  readonly diagnostics: StudioToolDiagnostics;
  readonly documents: StudioDocumentManagers;
}

export interface StudioDocumentManagers {
  readonly drafts: Pick<DraftManager, 'check' | 'expand' | 'condense' | 'prepareAugmentation'>;
  readonly project: Pick<ProjectManager, 'read'>;
}

export interface StudioInvokeResolverInput {
  readonly workspaceRoot: vscode.Uri;
  readonly sceneStem: string;
  readonly draftUri: vscode.Uri;
  readonly baseline: string;
}

const maxReportedIssues: number = 10;
const formatWhenTheProjectCannotBeRead: ProjectFormat = 'novel';

function describeContinuityIssue(issue: ContinuityIssue): string {
  return `- (${issue.severity}) ${issue.reason} — 해당 구간: "${excerpt(issue.original)}"`;
}

function describeGrammarIssue(issue: GrammarIssue): string {
  return `- ${issue.reason} → 제안: ${issue.suggestion} — "${excerpt(issue.original)}"`;
}

function describeToolFailure(tool: string): string {
  return `[도구 실패: ${tool}] 실행 중 오류가 나서 결과를 얻지 못했다. 도구 없이 판단하라.`;
}

function overflowLine(total: number): string[] {
  return total > maxReportedIssues
    ? [`- 외 ${total - maxReportedIssues}건은 에디터에서 확인.`]
    : [];
}

function excerpt(text: string): string {
  const trimmed: string = text.trim().replace(/\s+/g, ' ');
  return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
}

export class StudioInvokeResolver {
  public constructor(
    private readonly deps: StudioInvokeResolverDependencies,
    private readonly input: StudioInvokeResolverInput,
  ) {}

  public readonly resolve = async (request: StudioAgentInvokeRequest): Promise<string> => {
    try {
      switch (request.tool) {
        case 'continuityCheck':
          return await this.runContinuityCheck();
        case 'grammarCheck':
          return await this.runGrammarCheck();
        default:
          return await this.runTransform(request);
      }
    } catch (error) {
      this.deps.logger.warn(`Studio 도구 실행 실패(${request.tool}): ${String(error)}`);
      return describeToolFailure(request.tool);
    }
  };

  private async runContinuityCheck(): Promise<string> {
    const check: CheckDraftResult = await this.deps.documents.drafts.check({
      workspaceRoot: this.input.workspaceRoot,
      sceneStem: this.input.sceneStem,
      kind: 'continuity',
      text: this.input.baseline,
    });

    if (check.kind !== 'continuity') {
      return describeToolFailure('continuityCheck');
    }

    if (!check.hasFacts) {
      return '[도구 결과: continuityCheck] 대조할 설정 자료(canon)가 없어 검사할 수 없었다.';
    }

    await this.deps.diagnostics.publishContinuity(this.input.draftUri, check.issues);

    if (check.issues.length === 0) {
      return '[도구 결과: continuityCheck] 설정과 어긋나는 구간이 없다.';
    }

    return [
      `[도구 결과: continuityCheck] 불일치 ${check.issues.length}건 (에디터에도 표시됨)`,
      ...check.issues.slice(0, maxReportedIssues).map(describeContinuityIssue),
      ...overflowLine(check.issues.length),
    ].join('\n');
  }

  private async runGrammarCheck(): Promise<string> {
    const check: CheckDraftResult = await this.deps.documents.drafts.check({
      workspaceRoot: this.input.workspaceRoot,
      sceneStem: this.input.sceneStem,
      kind: 'grammar',
      text: this.input.baseline,
    });

    if (check.kind !== 'grammar') {
      return describeToolFailure('grammarCheck');
    }

    await this.deps.diagnostics.publishGrammar(this.input.draftUri, check.issues);

    if (check.issues.length === 0) {
      return '[도구 결과: grammarCheck] 문법·맞춤법 문제가 없다.';
    }

    return [
      `[도구 결과: grammarCheck] 문제 ${check.issues.length}건 (에디터에도 표시됨)`,
      ...check.issues.slice(0, maxReportedIssues).map(describeGrammarIssue),
      ...overflowLine(check.issues.length),
    ].join('\n');
  }

  private async runTransform(request: StudioAgentInvokeRequest): Promise<string> {
    const span: StudioAgentToolSpan | undefined = request.span;

    if (!span) {
      return `[도구 실패: ${request.tool}] span 없이 부를 수 없는 도구다.`;
    }

    const body: string = extractDraftBody(this.input.baseline);

    if (body.slice(span.startOffset, span.endOffset) !== span.oldText) {
      return `[도구 실패: ${request.tool}] span이 본문과 일치하지 않아 실행하지 못했다. 오프셋과 oldText를 본문 그대로 다시 맞춰라.`;
    }

    const roughDraft: string | undefined = await this.transformSpan(request, span);

    if (roughDraft === undefined) {
      return describeToolFailure(request.tool);
    }

    if (roughDraft.trim().length === 0) {
      return `[도구 실패: ${request.tool}] 빈 결과가 돌아왔다. 도구 없이 직접 고쳐 propose하라.`;
    }

    return [
      `[도구 결과: ${request.tool}] 아래는 초벌이다. 문맥에 맞게 다듬어 propose의 newText로 써라.`,
      roughDraft.trim(),
    ].join('\n');
  }

  private transformSpan(
    request: StudioAgentInvokeRequest,
    span: StudioAgentToolSpan,
  ): Promise<string | undefined> {
    if (request.tool === 'expand') {
      return this.expandSpan(span);
    }

    if (request.tool === 'condense') {
      return this.condenseSpan(span);
    }

    return this.augmentSpan(span, request.instruction);
  }

  private async expandSpan(span: StudioAgentToolSpan): Promise<string | undefined> {
    const expansion: ExpandDraftResult = await this.deps.documents.drafts.expand({
      workspaceRoot: this.input.workspaceRoot,
      selectedText: span.oldText,
      sceneStem: this.input.sceneStem,
    });

    if (expansion.kind === 'expanded') {
      return expansion.text;
    }

    return expansion.kind === 'empty' ? '' : undefined;
  }

  private async condenseSpan(span: StudioAgentToolSpan): Promise<string | undefined> {
    const condensation: CondenseDraftResult = await this.deps.documents.drafts.condense({
      workspaceRoot: this.input.workspaceRoot,
      sceneStem: this.input.sceneStem,
      format: await this.readProjectFormat(),
      body: span.oldText,
    });

    return condensation.ok ? condensation.text : undefined;
  }

  private async augmentSpan(
    span: StudioAgentToolSpan,
    instruction: string | undefined,
  ): Promise<string | undefined> {
    const { workspaceRoot, sceneStem } = this.input;
    const augmentation: AugmentDraftResult = await this.deps.documents.drafts.prepareAugmentation({
      workspaceRoot,
      draftSceneStem: sceneStem,
      sceneUri: scenePath(workspaceRoot, sceneStem),
      scope: 'selection',
      target: span.oldText,
      ...(instruction === undefined ? {} : { instruction }),
    });

    if (augmentation.kind === 'augmented') {
      return augmentation.text;
    }

    return augmentation.kind === 'empty' ? '' : undefined;
  }

  private async readProjectFormat(): Promise<ProjectFormat> {
    try {
      const project: StoryboardProject = await this.deps.documents.project.read(
        this.input.workspaceRoot,
      );
      return project.format;
    } catch {
      return formatWhenTheProjectCannotBeRead;
    }
  }
}
