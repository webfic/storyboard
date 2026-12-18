import { formatUsd, type NovelRunMode, type NovelStageName } from '@storyboard/story-contracts';
import type {
  NovelApprovalEventPayload,
  NovelProgressEventPayload,
  StoryboardResponsePayload,
} from '@storyboard/story-rpc';
import clsx from 'clsx';
import { PanelRightClose } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { sceneLabel, sceneStatusDotClasses, sceneStatusLabels } from '#ui/components/desk/SceneOutline';
import { Button } from '#ui/components/ui/Button';
import {
  budgetPercentOf,
  novelApprovalKindLabels,
  novelRunModeOptions,
  parseNovelApproval,
  parseNovelFinish,
  parseNovelProgress,
  parseNovelSpending,
  stagesBefore,
  stageStatesOf,
  type NovelRunFinish,
  type NovelRunModeOption,
  type NovelStageState,
} from '#ui/lib/novelRunView';
import { downloadText, manuscriptFileNameOf } from '#ui/lib/manuscriptDownload';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';
import type { SceneListItem, StoryboardEventMessage } from '#ui/lib/types';

type NovelStatus = StoryboardResponsePayload<'novel.status'>;
type RunPhase = 'idle' | 'running' | 'pausing';

export interface RunDrawerProps {
  readonly scenes: readonly SceneListItem[];
  readonly selectedStem: string | undefined;
  readonly onSelectScene: (stem: string) => void;
  readonly onClose?: () => void;
}

const progressLogLength: number = 40;
const sceneStatusLegendOrder: readonly SceneListItem['status'][] = ['ready', 'stale', 'missing'];

const stageChipClasses: Readonly<Record<NovelStageState, string>> = {
  done: 'border-sb-accent-background text-sb-fg',
  current: 'border-sb-border-focus bg-sb-bg-list-hover text-sb-fg',
  waiting: 'border-sb-border text-sb-fg-muted',
};

const stageMarks: Readonly<Record<NovelStageState, string>> = {
  done: ' ✓',
  current: ' …',
  waiting: '',
};

const outcomeNotes: Readonly<Record<NovelRunFinish['outcome'], string>> = {
  completed: '끝까지 마쳤습니다.',
  paused: '',
  cancelled: '',
  failed: '실패했습니다.',
};

export function RunDrawer({ scenes, selectedStem, onSelectScene, onClose }: RunDrawerProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [status, setStatus] = useState<NovelStatus | undefined>(undefined);
  const [statusVersion, setStatusVersion] = useState<number>(0);
  const [phase, setPhase] = useState<RunPhase>('idle');
  const [runMode, setRunMode] = useState<NovelRunMode>('auto');
  const [currentStage, setCurrentStage] = useState<NovelStageName | undefined>(undefined);
  const [doneStages, setDoneStages] = useState<ReadonlySet<NovelStageName>>(new Set());
  const [costUsd, setCostUsd] = useState<number>(0);
  const [progressLog, setProgressLog] = useState<readonly string[]>([]);
  const [approval, setApproval] = useState<NovelApprovalEventPayload | undefined>(undefined);
  const [finish, setFinish] = useState<NovelRunFinish | undefined>(undefined);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  useEffect(() => {
    let isStillShown: boolean = true;
    void callRpc<NovelStatus>(transport, 'novel.status', {})
      .then((loaded: NovelStatus) => {
        if (!isStillShown) {
          return;
        }
        setStatus(loaded);
        setPhase((current: RunPhase): RunPhase => (loaded.isRunning ? (current === 'idle' ? 'running' : current) : 'idle'));
        if (loaded.resumable !== undefined) {
          setRunMode(loaded.resumable.runMode);
          setDoneStages(new Set(loaded.resumable.completedStages));
        }
      })
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)));
    return (): void => {
      isStillShown = false;
    };
  }, [transport, statusVersion]);

  const plan: readonly NovelStageName[] = useMemo(
    () => (status?.stages ?? []).map((row: NovelStatus['stages'][number]): NovelStageName => row.name),
    [status],
  );

  const finishRun: (finished: NovelRunFinish) => void = useCallback((finished: NovelRunFinish): void => {
    if (finished.outcome === 'completed') {
      setDoneStages(new Set(plan));
    }
    setFinish(finished);
    setCostUsd(finished.costUsd);
    setApproval(undefined);
    setCurrentStage(undefined);
    setPhase('idle');
    setStatusVersion((version: number): number => version + 1);
  }, [plan]);

  const receiveHostMessage: (message: unknown) => void = useCallback(
    (message: unknown): void => {
      const event: StoryboardEventMessage = message as StoryboardEventMessage;
      if (event.type !== 'event') {
        return;
      }
      if (event.method === 'novel.progress') {
        const progress: NovelProgressEventPayload | undefined = parseNovelProgress(event.payload);
        if (progress === undefined) {
          return;
        }
        setPhase((current: RunPhase): RunPhase => (current === 'idle' ? 'running' : current));
        setCurrentStage(progress.stage);
        setDoneStages((done: ReadonlySet<NovelStageName>) => new Set([...done, ...stagesBefore(plan, progress.stage)]));
        setProgressLog((log: readonly string[]) => [`${labelOf(status, progress.stage)} · ${progress.message}`, ...log].slice(0, progressLogLength));
      } else if (event.method === 'novel.spending') {
        const spent: number | undefined = parseNovelSpending(event.payload);
        if (spent !== undefined) {
          setCostUsd(spent);
        }
      } else if (event.method === 'novel.approval') {
        setApproval(parseNovelApproval(event.payload));
      } else if (event.method === 'novel.finished') {
        const finished: NovelRunFinish | undefined = parseNovelFinish(event.payload);
        if (finished !== undefined) {
          finishRun(finished);
        }
      }
    },
    [plan, status, finishRun],
  );
  useHostMessages(receiveHostMessage);

  const start = async (shouldResume: boolean): Promise<void> => {
    setPhase('running');
    setFailure(undefined);
    setFinish(undefined);
    setCostUsd(0);
    setProgressLog([]);
    if (!shouldResume) {
      setDoneStages(new Set());
    }
    try {
      finishRun(await callRpc<NovelRunFinish>(transport, 'novel.run', { runMode, shouldResume }));
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
      setPhase('idle');
      setStatusVersion((version: number): number => version + 1);
    }
  };

  const pause = async (): Promise<void> => {
    setPhase('pausing');
    setApproval(undefined);
    await callRpc(transport, 'novel.pause', {});
  };

  const answer = async (isApproved: boolean): Promise<void> => {
    if (approval === undefined) {
      return;
    }
    setApproval(undefined);
    await callRpc(transport, 'novel.approve', { approvalId: approval.approvalId, isApproved });
  };

  const isIdle: boolean = phase === 'idle';
  const resumable: NovelStatus['resumable'] = isIdle ? status?.resumable : undefined;

  return (
    <section aria-label="장편 실행" className="flex min-w-0 flex-col gap-3 rounded-lg border border-sb-border bg-sb-bg-widget p-3">
      <header className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-sm font-semibold text-sb-fg">장편 실행</h2>
        <span className="flex items-center gap-1">
          {phase === 'running' ? (
            <Button variant="secondary" onClick={() => void pause()}>
              일시정지
            </Button>
          ) : null}
          {phase === 'pausing' ? <span className="text-xs text-sb-fg-muted">씬 경계에서 멈추는 중…</span> : null}
          {isIdle && resumable === undefined ? (
            <Button disabled={status === undefined} onClick={() => void start(false)}>
              실행
            </Button>
          ) : null}
          {onClose === undefined ? null : (
            <button
              type="button"
              aria-label="서랍 닫기"
              onClick={onClose}
              className="cursor-pointer rounded border border-transparent bg-transparent p-1 text-sb-fg-muted hover:text-sb-fg focus-visible:ring-1 focus-visible:ring-sb-border-focus"
            >
              <PanelRightClose size={16} aria-hidden />
            </button>
          )}
        </span>
      </header>

      {resumable === undefined ? null : (
        <div className="flex flex-col gap-2 rounded-md border border-sb-border p-2.5">
          <p className="m-0 text-xs text-sb-fg">
            끊긴 실행이 있습니다. 끝난 단계:{' '}
            {resumable.completedStages.length === 0
              ? '없음'
              : resumable.completedStages.map((stage: NovelStageName) => labelOf(status, stage)).join(', ')}
          </p>
          {resumable.lastError === undefined ? null : (
            <p className="m-0 text-xs text-sb-fg-error">{resumable.lastError}</p>
          )}
          <span className="flex gap-1.5">
            <Button onClick={() => void start(true)}>이어 가기</Button>
            <Button variant="secondary" onClick={() => void start(false)}>
              처음부터
            </Button>
          </span>
        </div>
      )}

      {approval === undefined ? null : (
        <div role="alertdialog" aria-label="승인 기다림" className="flex flex-col gap-2 rounded-md border border-sb-border-focus p-2.5">
          <p className="m-0 text-xs font-semibold text-sb-fg">{novelApprovalKindLabels[approval.kind]} 승인을 기다립니다</p>
          <p className="m-0 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-sb-fg-muted">{approval.info}</p>
          <span className="flex gap-1.5">
            <Button onClick={() => void answer(true)}>승인하고 계속</Button>
            <Button variant="secondary" onClick={() => void answer(false)}>
              여기서 멈추기
            </Button>
          </span>
        </div>
      )}

      {failure === undefined ? null : (
        <p role="alert" className="m-0 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error">
          {failure}
        </p>
      )}
      {finish === undefined ? null : (
        <p role="status" className="m-0 text-xs text-sb-fg">
          {`${outcomeNotes[finish.outcome]} ${finish.message}`.trim()}
        </p>
      )}

      <DrawerSection title="단계">
        <ol aria-label="단계" className="m-0 flex list-none flex-wrap gap-1 p-0">
          {stageStatesOf(plan, doneStages, currentStage).map((state: NovelStageState, stageIndex: number) => (
            <li
              key={plan[stageIndex]}
              aria-current={state === 'current' ? 'step' : undefined}
              className={clsx('rounded-full border px-2 py-0.5 text-xs', stageChipClasses[state])}
            >
              {labelOf(status, plan[stageIndex])}
              {stageMarks[state]}
            </li>
          ))}
        </ol>
      </DrawerSection>

      <DrawerSection title="씬 상태">
        {scenes.length === 0 ? (
          <p className="m-0 text-xs text-sb-fg-muted">아직 씬이 없습니다. 실행하면 장 계획과 씬부터 만듭니다.</p>
        ) : (
          <SceneGrid scenes={scenes} selectedStem={selectedStem} onSelectScene={onSelectScene} />
        )}
      </DrawerSection>

      <DrawerSection title="비용">
        <CostMeter costUsd={costUsd} budgetUsd={status?.budgetUsd ?? 0} />
      </DrawerSection>

      <DrawerSection title="실행 방식">
        <div role="radiogroup" aria-label="실행 방식" className="flex flex-wrap gap-1">
          {novelRunModeOptions.map((option: NovelRunModeOption) => (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={runMode === option.mode}
              disabled={!isIdle}
              onClick={() => setRunMode(option.mode)}
              className={clsx(
                'cursor-pointer rounded-full border px-2 py-0.5 text-xs disabled:cursor-default disabled:opacity-60',
                runMode === option.mode ? 'border-sb-border-focus text-sb-fg' : 'border-sb-border text-sb-fg-muted',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </DrawerSection>

      <DrawerSection title="원고">
        <ManuscriptDownload />
      </DrawerSection>

      <DrawerSection title="진행 로그">
        {progressLog.length === 0 ? (
          <p className="m-0 text-xs text-sb-fg-muted">{isIdle ? '실행하면 여기에 진행이 나옵니다.' : '시작하는 중…'}</p>
        ) : (
          <ol aria-label="진행 로그" className="m-0 flex max-h-48 list-none flex-col gap-0.5 overflow-auto p-0 text-xs leading-snug text-sb-fg-muted">
            {progressLog.map((line: string, lineIndex: number) => (
              <li key={`${progressLog.length - lineIndex}`}>{line}</li>
            ))}
          </ol>
        )}
      </DrawerSection>
    </section>
  );
}

function labelOf(status: NovelStatus | undefined, stage: NovelStageName | undefined): string {
  return status?.stages.find((row: NovelStatus['stages'][number]): boolean => row.name === stage)?.label ?? stage ?? '';
}

function DrawerSection({ title, children }: { readonly title: string; readonly children: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="m-0 text-xs font-normal text-sb-fg-muted">{title}</h3>
      {children}
    </div>
  );
}

function SceneGrid({
  scenes,
  selectedStem,
  onSelectScene,
}: Pick<RunDrawerProps, 'scenes' | 'selectedStem' | 'onSelectScene'>): React.ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-8 gap-1">
        {scenes.map((scene: SceneListItem) => (
          <button
            key={scene.stem}
            type="button"
            title={`${sceneLabel(scene)} · ${sceneStatusLabels[scene.status]}`}
            aria-label={`${sceneLabel(scene)} · ${sceneStatusLabels[scene.status]}`}
            aria-current={scene.stem === selectedStem ? 'true' : undefined}
            onClick={() => onSelectScene(scene.stem)}
            className={clsx(
              'h-4 cursor-pointer rounded-sm border-0 p-0 outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
              sceneStatusDotClasses[scene.status],
              scene.stem === selectedStem ? 'ring-1 ring-sb-fg' : '',
            )}
          />
        ))}
      </div>
      <p className="m-0 flex flex-wrap gap-x-2 text-[11px] text-sb-fg-muted">
        {sceneStatusLegendOrder.map((sceneStatus: SceneListItem['status']) => (
          <span key={sceneStatus} className="flex items-center gap-1">
            <span aria-hidden className={clsx('inline-block h-2 w-2 rounded-sm', sceneStatusDotClasses[sceneStatus])} />
            {sceneStatusLabels[sceneStatus]}
          </span>
        ))}
      </p>
    </div>
  );
}

function CostMeter({ costUsd, budgetUsd }: { readonly costUsd: number; readonly budgetUsd: number }): React.ReactElement {
  const percent: number | undefined = budgetPercentOf(costUsd, budgetUsd);
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-sb-border px-2.5 py-2">
      <p className="m-0 text-xs text-sb-fg-muted">
        <b className="text-sm text-sb-fg">{formatUsd(costUsd)}</b>{' '}
        {percent === undefined ? '· 상한 없음 (설정 › 생성에서 정함)' : `/ 상한 ${formatUsd(budgetUsd)}`}
      </p>
      {percent === undefined ? null : (
        <div
          role="meter"
          aria-label="예산 사용"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          className="h-1.5 rounded-full bg-sb-border"
        >
          <div className="h-1.5 rounded-full bg-sb-accent-background" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

const unavailableManuscriptNotes: Readonly<Record<'no-work' | 'not-assembled', string>> = {
  'no-work': '열린 작품이 없습니다.',
  'not-assembled': '조립된 원고가 아직 없습니다. 장편 실행을 «원고 조립»까지 돌리면 받을 수 있습니다.',
};

function ManuscriptDownload(): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [note, setNote] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const download = async (): Promise<void> => {
    setIsLoading(true);
    setNote(undefined);
    try {
      const exported: StoryboardResponsePayload<'manuscript.export'> = await callRpc(transport, 'manuscript.export', {});
      if (exported.isReady && exported.markdown !== undefined) {
        downloadText(manuscriptFileNameOf(exported.projectName ?? ''), exported.markdown);
        setNote('원고를 받았습니다.');
      } else if (exported.reason === 'failed' || exported.reason === undefined) {
        setNote(exported.message ?? '원고를 읽지 못했습니다.');
      } else {
        setNote(unavailableManuscriptNotes[exported.reason]);
      }
    } catch (error: unknown) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="secondary" disabled={isLoading} onClick={() => void download()}>
        {isLoading ? '원고를 모으는 중…' : '원고 받기 (.md)'}
      </Button>
      {note === undefined ? null : (
        <p role="status" className="m-0 text-xs text-sb-fg-muted">
          {note}
        </p>
      )}
    </div>
  );
}
