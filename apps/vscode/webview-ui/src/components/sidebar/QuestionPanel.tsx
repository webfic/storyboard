import React, { useCallback, useEffect, useState } from 'react';

import { Button } from '@webview/components/ui/Button';
import { SectionHeader } from '@webview/components/ui/SectionHeader';
import { sbInputClass } from '@webview/components/ui/formClasses';
import { callRpc } from '@webview/lib/rpcClient';
import type {
  StudioQuestionAnswer,
  StudioQuestionScope,
  StudioQuestionView,
} from '@storyboard/story-contracts';
import type { VscodeApi } from '@webview/lib/vscodeApi';

const panelClass: string =
  'flex flex-col gap-4 rounded-xl border border-sb-border bg-sb-bg-sidebar/90 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]';
const optionClass: string =
  'flex w-full cursor-pointer items-start gap-2 rounded-md border border-sb-border px-3 py-2 text-left text-sm leading-normal hover:bg-sb-bg-list-hover disabled:cursor-default disabled:opacity-60';

interface QuestionListing {
  readonly ok: boolean;
  readonly message?: string;
  readonly questions: readonly StudioQuestionView[];
  readonly notes: readonly string[];
}

interface QuestionAnswering extends QuestionListing {
  readonly lines: readonly string[];
}

export type QuestionPanelProps = {
  readonly scope: StudioQuestionScope;
  readonly vscodeApi?: VscodeApi;
  readonly onBack?: () => void;
};

function keyOf(question: StudioQuestionView): string {
  return `${question.kind}:${question.id}`;
}

function scopeTitle(scope: StudioQuestionScope): string {
  return scope.kind === 'project' ? '연대기 제안' : `${scope.stem}의 질문`;
}

function picksLabel(question: StudioQuestionView, count: number): string {
  if (question.picks?.mode === 'keep') {
    return count === 0 ? '하나도 쓰지 않기' : `고른 ${count}개 쓰기`;
  }

  return count === 0 ? '뺄 것 없음' : `고른 ${count}개 빼기`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function QuestionPanel({
  scope,
  vscodeApi,
  onBack,
}: QuestionPanelProps): React.ReactElement {
  const scopeKey: string = scope.kind === 'project' ? 'project' : `scene:${scope.stem}`;
  const [questions, setQuestions] = useState<readonly StudioQuestionView[] | undefined>(undefined);
  const [notes, setNotes] = useState<readonly string[]>([]);
  const [lines, setLines] = useState<readonly string[]>([]);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set<string>());
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set<number>());
  const [writtenText, setWrittenText] = useState<string>('');
  const [isWriting, setIsWriting] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const settle: (listing: QuestionListing) => void = useCallback(
    (listing: QuestionListing): void => {
      setQuestions(listing.questions);
      setNotes(listing.notes);
      setPicked(new Set<number>());
      setWrittenText('');
      setIsWriting(false);
      setError(listing.ok ? undefined : listing.message);
    },
    [],
  );

  useEffect(() => {
    setQuestions(undefined);
    setLines([]);
    setSkipped(new Set<string>());
    if (!vscodeApi) {
      return;
    }

    void callRpc<QuestionListing>(vscodeApi, 'questions.list', { scope })
      .then(settle)
      .catch((listError: unknown) => {
        setQuestions([]);
        setError(errorMessage(listError, '질문을 읽지 못했습니다.'));
      });
  }, [vscodeApi, scopeKey]);

  const current: StudioQuestionView | undefined = questions?.find(
    (question) => !skipped.has(keyOf(question)),
  );

  const answer = (question: StudioQuestionView, reply: StudioQuestionAnswer): void => {
    if (!vscodeApi) {
      return;
    }

    setIsBusy(true);
    void callRpc<QuestionAnswering>(vscodeApi, 'questions.answer', {
      scope,
      kind: question.kind,
      id: question.id,
      answer: reply,
    })
      .then((answered) => {
        if (answered.ok) {
          setLines(answered.lines);
          settle(answered);
        } else {
          setError(answered.message ?? '답을 적지 못했습니다.');
        }
      })
      .catch((answerError: unknown) => setError(errorMessage(answerError, '답을 적지 못했습니다.')))
      .finally(() => setIsBusy(false));
  };

  const skip = (question: StudioQuestionView): void => {
    setSkipped((before) => new Set<string>([...before, keyOf(question)]));
    setPicked(new Set<number>());
    setWrittenText('');
    setIsWriting(false);
    setError(undefined);
  };

  const togglePick = (number: number): void => {
    setPicked((before) => {
      const next: Set<number> = new Set<number>(before);
      if (next.has(number)) {
        next.delete(number);
      } else {
        next.add(number);
      }
      return next;
    });
  };

  const header: React.ReactElement = (
    <div className="flex items-start justify-between gap-2">
      <SectionHeader eyebrow="질문" title={scopeTitle(scope)} />
      {onBack === undefined ? null : <Button onClick={onBack}>대화로</Button>}
    </div>
  );

  if (questions === undefined) {
    return (
      <div className={panelClass}>
        {header}
        <p className="m-0 text-sm text-sb-fg-muted">질문을 읽는 중입니다…</p>
      </div>
    );
  }

  const remaining: number = questions.length;
  const written: React.ReactElement | null =
    lines.length === 0 ? null : (
      <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="적은 것">
        {lines.map((line, index) => (
          <li key={`${index}`} className="text-xs text-sb-fg-muted">
            ✓ {line}
          </li>
        ))}
      </ul>
    );
  const noteList: React.ReactElement | null =
    notes.length === 0 ? null : (
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {notes.map((note) => (
          <li key={note} className="text-xs text-sb-fg-muted">
            {note}
          </li>
        ))}
      </ul>
    );

  if (current === undefined) {
    return (
      <div className={panelClass}>
        {header}
        {written}
        {noteList}
        {remaining === 0 ? (
          <p className="m-0 text-sm">답할 질문이 없습니다.</p>
        ) : (
          <>
            <p className="m-0 text-sm">
              건너뛴 질문 {remaining}개가 남아 있습니다. 초고가 정한 것에 답하지 않으면 다음 씬을
              쓰지 않습니다.
            </p>
            <Button onClick={() => setSkipped(new Set<string>())}>처음부터 다시</Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={panelClass}>
      {header}
      {written}
      {noteList}
      <p className="m-0 text-xs text-sb-fg-muted">
        남은 질문 {remaining}개{skipped.size === 0 ? '' : ` · 건너뛴 것 ${skipped.size}개`} ·{' '}
        {current.title}
      </p>
      <p className="m-0 whitespace-pre-wrap text-sm font-medium">{current.text}</p>
      {current.notes.map((note) => (
        <p key={note} className="m-0 text-xs text-sb-fg-muted">
          {note}
        </p>
      ))}
      {error ? <p className="m-0 text-sm text-sb-fg-error">{error}</p> : null}
      {current.choices.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          {current.choices.map((choice) => (
            <button
              key={choice.number}
              type="button"
              className={optionClass}
              disabled={isBusy}
              onClick={() => answer(current, { kind: 'choice', number: choice.number })}
            >
              <span className="text-sb-fg-muted">{choice.number}.</span>
              <span className="flex-1">{choice.label}</span>
            </button>
          ))}
        </div>
      )}
      {current.picks === undefined ? null : (
        <div className="flex flex-col gap-2">
          {current.picks.items.map((item, index) => (
            <label key={`${index}`} className={optionClass}>
              <input
                type="checkbox"
                checked={picked.has(index + 1)}
                disabled={isBusy}
                onChange={() => togglePick(index + 1)}
              />
              <span className="flex-1">{item}</span>
            </label>
          ))}
          <Button
            variant="primary"
            disabled={isBusy}
            onClick={() =>
              answer(current, {
                kind: 'picks',
                numbers: [...picked].sort((left, right) => left - right),
              })
            }
          >
            {picksLabel(current, picked.size)}
          </Button>
        </div>
      )}
      {current.writeHint !== undefined && isWriting ? (
        <div className="flex flex-col gap-2">
          <textarea
            className={`${sbInputClass} min-h-[4rem]`}
            placeholder={current.writeHint}
            value={writtenText}
            onChange={(event) => setWrittenText(event.target.value)}
          />
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={isBusy || writtenText.trim().length === 0}
              onClick={() => answer(current, { kind: 'written', text: writtenText.trim() })}
            >
              이렇게 적기
            </Button>
            <Button onClick={() => setIsWriting(false)}>취소</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {current.writeHint === undefined ? null : (
            <Button disabled={isBusy} onClick={() => setIsWriting(true)}>
              직접 쓰기
            </Button>
          )}
          <Button disabled={isBusy} onClick={() => skip(current)}>
            건너뛰기
          </Button>
        </div>
      )}
    </div>
  );
}
