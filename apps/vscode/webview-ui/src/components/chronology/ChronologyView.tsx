import React, { useEffect, useMemo, useState } from 'react';

import { ChronologyTable } from '@webview/components/chronology/ChronologyTable';
import { QuestionBand } from '@webview/components/sidebar/QuestionBand';
import { QuestionPanel } from '@webview/components/sidebar/QuestionPanel';
import { SectionHeader } from '@webview/components/ui/SectionHeader';
import { callRpc } from '@webview/lib/rpcClient';
import type { VscodeApi } from '@webview/lib/vscodeApi';
import type { ChronologyBoard, StudioQuestionScope } from '@storyboard/story-contracts';
import type { ChronologyPanelInitialData } from '@storyboard/story-rpc';

interface BoardResponse {
  readonly ok: boolean;
  readonly message?: string;
  readonly board?: ChronologyBoard;
}

type BoardBodyProps = {
  readonly board: ChronologyBoard;
  readonly personId?: string;
  readonly onChoosePerson: (personId: string | undefined) => void;
  readonly onOpen: (path: string) => void;
};

const projectScope: StudioQuestionScope = { kind: 'project' };
const unreadableMessage: string = '연대기를 읽지 못했습니다.';
const filterButtonClass: string =
  'cursor-pointer rounded-full border border-sb-border bg-sb-bg-widget px-2.5 py-0.5 text-xs text-sb-fg outline-none hover:border-sb-border-focus focus-visible:ring-1 focus-visible:ring-sb-border-focus aria-pressed:border-sb-border-focus aria-pressed:font-semibold';
const linkClass: string =
  'cursor-pointer border-0 bg-transparent p-0 text-left text-sb-fg-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-sb-border-focus';

export function describeFrame(board: ChronologyBoard): string {
  return [
    board.dayOne === undefined ? '' : `1일째: ${board.dayOne}`,
    board.date === undefined ? '' : `날짜 ${board.date}부터`,
  ]
    .filter((part) => part.length > 0)
    .join(' · ');
}

function NoChronology(): React.ReactElement {
  return (
    <div className="flex flex-col gap-1 rounded border border-dashed border-sb-border p-3">
      <p className="m-0 text-sm font-medium">이 작품에는 연대기가 없습니다.</p>
      <p className="m-0 text-sm text-sb-fg-muted">
        연대기 없이도 지금처럼 생성합니다. 씬을 날에 놓거나(CLI{' '}
        <code>storyboard chronology place</code>) 위의 연대기 제안을 받으면 여기에 날마다 보입니다.
      </p>
    </div>
  );
}

function BoardBody({
  board,
  personId,
  onChoosePerson,
  onOpen,
}: BoardBodyProps): React.ReactElement {
  const frame: string = describeFrame(board);

  return (
    <>
      {frame.length === 0 ? null : <p className="m-0 text-sm text-sb-fg-muted">{frame}</p>}
      {board.findings.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="연대기 검사">
          {board.findings.map((finding) => (
            <li
              key={finding.message}
              className={`text-sm ${finding.isConflict ? 'text-sb-fg-error' : 'text-sb-fg-muted'}`}
            >
              {finding.isConflict ? '! ' : '? '}
              {finding.message}
            </li>
          ))}
        </ul>
      )}
      {board.people.length === 0 ? null : (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="인물">
          <button
            type="button"
            className={filterButtonClass}
            aria-pressed={personId === undefined}
            onClick={(): void => onChoosePerson(undefined)}
          >
            모두
          </button>
          {board.people.map((person) => (
            <button
              key={person.id}
              type="button"
              className={filterButtonClass}
              aria-pressed={personId === person.id}
              onClick={(): void => onChoosePerson(person.id)}
            >
              {person.name}
            </button>
          ))}
        </div>
      )}
      {board.days.length === 0 ? (
        board.exists ? (
          <p className="m-0 text-sm text-sb-fg-muted">날에 놓인 씬이나 사건이 아직 없습니다.</p>
        ) : null
      ) : (
        <ChronologyTable board={board} personId={personId} onOpen={onOpen} />
      )}
      {board.unplaced.length === 0 ? null : (
        <section className="flex flex-col gap-1">
          <h3 className="m-0 text-sm font-medium">날에 놓이지 않은 씬 {board.unplaced.length}개</h3>
          <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
            {board.unplaced.map((scene) => (
              <li key={scene.stem}>
                <button
                  type="button"
                  className={`${linkClass} text-sm`}
                  aria-label={`씬 ${scene.stem} 열기`}
                  onClick={(): void => onOpen(scene.path)}
                >
                  {scene.stem}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function ChronologyView({
  initialData,
}: {
  readonly initialData: ChronologyPanelInitialData;
}): React.ReactElement {
  const vscodeApi: VscodeApi | undefined = useMemo(() => window.acquireVsCodeApi?.(), []);
  const [board, setBoard] = useState<ChronologyBoard | undefined>(undefined);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [readCount, setReadCount] = useState<number>(0);
  const [isQuestionView, setIsQuestionView] = useState<boolean>(false);
  const [personId, setPersonId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const receiveHostMessage = (
      event: MessageEvent<{ readonly type?: string; readonly method?: string }>,
    ): void => {
      if (event.data?.type === 'event' && event.data.method === 'chronology.changed') {
        setReadCount((count) => count + 1);
      }
    };
    window.addEventListener('message', receiveHostMessage);
    return (): void => window.removeEventListener('message', receiveHostMessage);
  }, []);

  useEffect(() => {
    if (vscodeApi === undefined || !initialData.isStoryboardProject) {
      return;
    }
    void callRpc<BoardResponse>(vscodeApi, 'chronology.board', {})
      .then((response) => {
        setMessage(
          response.ok && response.board !== undefined
            ? undefined
            : (response.message ?? unreadableMessage),
        );
        if (response.board !== undefined) {
          setBoard(response.board);
        }
      })
      .catch((error: unknown) =>
        setMessage(error instanceof Error ? error.message : unreadableMessage),
      );
  }, [vscodeApi, readCount, initialData.isStoryboardProject]);

  const open = (path: string): void => {
    if (vscodeApi !== undefined && path.length > 0) {
      void callRpc(vscodeApi, 'chronology.open', { path }).catch(() => undefined);
    }
  };
  const knownPersonId: string | undefined = board?.people.some(({ id }) => id === personId)
    ? personId
    : undefined;

  return (
    <main className="flex min-h-screen flex-col gap-3 bg-sb-bg p-4 text-sb-fg">
      <SectionHeader eyebrow="Storyboard" title={initialData.title} />
      {!initialData.isStoryboardProject ? (
        <p className="m-0 text-sm text-sb-fg-muted">
          Storyboard 작품 폴더를 열면 연대기가 보입니다.
        </p>
      ) : isQuestionView ? (
        <QuestionPanel
          scope={projectScope}
          vscodeApi={vscodeApi}
          onBack={(): void => {
            setIsQuestionView(false);
            setReadCount((count) => count + 1);
          }}
        />
      ) : (
        <>
          <QuestionBand
            scope={projectScope}
            refreshKey={`board:${readCount}`}
            vscodeApi={vscodeApi}
            onOpen={(): void => setIsQuestionView(true)}
          />
          {message === undefined ? null : <p className="m-0 text-sm text-sb-fg-error">{message}</p>}
          {board === undefined ? (
            message === undefined ? (
              <p className="m-0 text-sm text-sb-fg-muted">연대기를 읽는 중입니다…</p>
            ) : null
          ) : board.exists ? (
            <BoardBody
              board={board}
              personId={knownPersonId}
              onChoosePerson={setPersonId}
              onOpen={open}
            />
          ) : (
            <>
              <NoChronology />
              <BoardBody
                board={board}
                personId={knownPersonId}
                onChoosePerson={setPersonId}
                onOpen={open}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}

export function parseChronologyPanelInitialData(value: unknown): ChronologyPanelInitialData {
  const isData: boolean =
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { title?: unknown }).title === 'string' &&
    typeof (value as { isStoryboardProject?: unknown }).isStoryboardProject === 'boolean';
  return isData
    ? (value as ChronologyPanelInitialData)
    : { title: '연대기', isStoryboardProject: false };
}
