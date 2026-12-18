import {
  novelStageLabel,
  resolveNovelPipelinePlan,
  type NovelManager,
  type NovelRunResult,
  type ProjectManager,
  type RunGate,
  type WorkspaceHoldResult,
} from '@storyboard/story-app';
import type { NovelRunMode, NovelStageName, UsageAmount } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { NovelRunState } from '@storyboard/story-model';
import type {
  NovelApprovalEventPayload,
  NovelProgressEventPayload,
  NovelSpendingEventPayload,
  StoryboardRequestPayload,
  StoryboardResponsePayload,
} from '@storyboard/story-rpc';

import type { StoryboardRpcHandlers } from '#rpc-host/screenRpcServer';

export interface NovelRpcDependencies {
  readonly novel: Pick<NovelManager, 'run' | 'findResumableRun' | 'readRunBudgetUsd'>;
  readonly project: Pick<ProjectManager, 'read'>;
  readonly runGate: Pick<RunGate, 'hold'>;
  readonly getProjectRoot: () => Promise<StoryUri | undefined>;
  readonly publish: (method: string, payload: unknown) => void;
}

type NovelApprovalKind = NovelApprovalEventPayload['kind'];
type ApprovalAnswer = (isApproved: boolean) => void;

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';
const alreadyRunningMessage: string = '장편 실행이 이미 돌고 있습니다.';
const novelRunLockLabel: string = 'novel generate';

export class NovelRpc {
  private isRunning: boolean = false;
  private isPauseRequested: boolean = false;
  private readonly waitingApprovals: Map<string, ApprovalAnswer> = new Map();

  public constructor(private readonly deps: NovelRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'novel.status': this.status,
      'novel.run': this.run,
      'novel.pause': this.pause,
      'novel.approve': this.approve,
    };
  }

  private readonly status = async (): Promise<StoryboardResponsePayload<'novel.status'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();
    const resumable: NovelRunState | undefined =
      root === undefined || this.isRunning
        ? undefined
        : await this.deps.novel.findResumableRun(root, { holdsRunLock: false });

    return {
      stages: resolveNovelPipelinePlan().map((name: NovelStageName) => ({
        name,
        label: novelStageLabel(name),
      })),
      budgetUsd: this.deps.novel.readRunBudgetUsd(),
      isRunning: this.isRunning,
      ...(resumable === undefined
        ? {}
        : {
            resumable: {
              runMode: resumable.runMode,
              completedStages: [...resumable.completedStages],
              ...(resumable.lastError === undefined ? {} : { lastError: resumable.lastError }),
            },
          }),
    };
  };

  private readonly run = async (
    payload: StoryboardRequestPayload<'novel.run'>,
  ): Promise<StoryboardResponsePayload<'novel.run'>> => {
    const root: StoryUri | undefined = await this.deps.getProjectRoot();

    if (root === undefined) {
      throw new Error(missingProjectMessage);
    }

    if (this.isRunning) {
      throw new Error(alreadyRunningMessage);
    }

    this.isRunning = true;
    this.isPauseRequested = false;

    try {
      const held: WorkspaceHoldResult<NovelRunResult> = await this.deps.runGate.hold(
        root,
        novelRunLockLabel,
        () => this.runNovel(root, payload.runMode, payload.shouldResume),
      );

      if (!held.ok) {
        throw new Error(held.message);
      }

      const finished: StoryboardResponsePayload<'novel.run'> = {
        outcome: held.value.outcome,
        message: held.value.message,
        costUsd: held.value.spending.costUsd,
        budgetUsd: held.value.spending.budgetUsd,
        isOverBudget: held.value.spending.isOverBudget,
      };
      this.deps.publish('novel.finished', finished);
      return finished;
    } finally {
      this.isRunning = false;
      this.answerEveryWaitingApproval({ isApproved: false });
    }
  };

  private readonly pause = async (): Promise<StoryboardResponsePayload<'novel.pause'>> => {
    if (this.isRunning) {
      this.isPauseRequested = true;
      this.answerEveryWaitingApproval({ isApproved: false });
    }

    return { isRunning: this.isRunning };
  };

  private readonly approve = async (
    payload: StoryboardRequestPayload<'novel.approve'>,
  ): Promise<StoryboardResponsePayload<'novel.approve'>> => {
    const answer: ApprovalAnswer | undefined = this.waitingApprovals.get(payload.approvalId);

    if (answer === undefined) {
      return { isWaiting: false };
    }

    this.waitingApprovals.delete(payload.approvalId);
    answer(payload.isApproved);
    return { isWaiting: true };
  };

  private async runNovel(
    root: StoryUri,
    runMode: NovelRunMode,
    shouldResume: boolean,
  ): Promise<NovelRunResult> {
    const resumeState: NovelRunState | undefined = shouldResume
      ? await this.deps.novel.findResumableRun(root, { holdsRunLock: true })
      : undefined;

    return await this.deps.novel.run({
      workspaceUri: root,
      project: await this.deps.project.read(root),
      runMode,
      ...(resumeState === undefined ? {} : { resumeState }),
      onProgress: this.publishProgress,
      onSpendingChange: this.publishSpending,
      requestApproval: this.requestApproval,
      shouldCancel: (): boolean => false,
      shouldPause: (): boolean => this.isPauseRequested,
    });
  }

  private readonly publishProgress = (stage: NovelStageName, message: string): void => {
    const event: NovelProgressEventPayload = { stage, message };
    this.deps.publish('novel.progress', event);
  };

  private readonly publishSpending = (reading: UsageAmount): void => {
    const event: NovelSpendingEventPayload = { costUsd: reading.costUsd };
    this.deps.publish('novel.spending', event);
  };

  private readonly requestApproval = (kind: NovelApprovalKind, info: string): Promise<boolean> => {
    if (this.isPauseRequested) {
      return Promise.resolve(false);
    }

    const approvalId: string = crypto.randomUUID();
    const event: NovelApprovalEventPayload = { approvalId, kind, info };

    return new Promise((resolve: (isApproved: boolean) => void): void => {
      this.waitingApprovals.set(approvalId, resolve);
      this.deps.publish('novel.approval', event);
    });
  };

  private answerEveryWaitingApproval(answer: { readonly isApproved: boolean }): void {
    for (const resolve of this.waitingApprovals.values()) {
      resolve(answer.isApproved);
    }
    this.waitingApprovals.clear();
  }
}
