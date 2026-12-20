import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { ManuscriptEditor, type ManuscriptPerson } from '#ui/components/desk/ManuscriptEditor';
import { Button } from '#ui/components/ui/Button';
import { EmptyState } from '#ui/components/ui/EmptyState';
import { FailureNotice } from '#ui/components/ui/failureNotice';
import { completionPrefixOf } from '#ui/lib/manuscriptMarks';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useScreenTransport } from '#ui/lib/screenTransport';
import type { SceneListItem } from '#ui/lib/types';
import type { DraftSaveState, DraftText, UnsavedDrafts } from '#ui/lib/unsavedDrafts';
import type { DraftFinding, StoryboardResponsePayload } from '@storyboard/story-rpc';
import { FileText } from 'lucide-react';

type ReviewKind = 'grammar' | 'continuity' | 'consistency';

const autosaveDelayMs: number = 1500;
const completionPrefixLength: number = 2000;
const collapsedFindingCount: number = 5;

const saveStateLabels: Readonly<Record<DraftSaveState, string>> = {
  idle: '',
  waiting: '고치는 중',
  saving: '저장하는 중…',
  saved: '저장했습니다',
  failed: '저장하지 못했습니다',
};

const reviewKindLabels: Readonly<Record<ReviewKind, string>> = {
  grammar: '문법',
  continuity: '연속성',
  consistency: '모순',
};

export interface ManuscriptPaneProps {
  readonly scene: SceneListItem;
  readonly people: readonly ManuscriptPerson[];
  readonly draftVersion: number;
  readonly isGenerating: boolean;
  readonly unsavedDrafts: UnsavedDrafts;
  readonly onGenerate: (scene: SceneListItem) => void;
  readonly onOpenInStudio: (scene: SceneListItem) => void;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ManuscriptPane(props: ManuscriptPaneProps): React.ReactElement {
  const { scene, people, draftVersion, isGenerating, unsavedDrafts } = props;
  const transport: IRpcTransport = useScreenTransport();
  const saveState: DraftSaveState = useSyncExternalStore(
    unsavedDrafts.subscribe,
    (): DraftSaveState => unsavedDrafts.stateOf(scene.stem),
  );
  const [body, setBody] = useState<string>('');
  const [hasDraft, setHasDraft] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadFailure, setLoadFailure] = useState<string | undefined>(undefined);
  const [loadAttempt, setLoadAttempt] = useState<number>(0);
  const [slopFindings, setSlopFindings] = useState<DraftFinding[]>([]);
  const [reviewFindings, setReviewFindings] = useState<DraftFinding[]>([]);
  const [reviewing, setReviewing] = useState<ReviewKind | undefined>(undefined);
  const [suggestion, setSuggestion] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [showsAllFindings, setShowsAllFindings] = useState<boolean>(false);
  const latestBody: React.MutableRefObject<string> = useRef<string>('');
  const saveTimer: React.MutableRefObject<ReturnType<typeof setTimeout> | undefined> = useRef<
    ReturnType<typeof setTimeout> | undefined
  >(undefined);

  const checkSlop: (text: string) => Promise<void> = useCallback(
    async (text: string): Promise<void> => {
      try {
        const checked: StoryboardResponsePayload<'drafts.check'> = await callRpc(transport, 'drafts.check', {
          sceneStem: scene.stem,
          kind: 'slop',
          text,
        });
        setSlopFindings(checked.findings);
      } catch (error: unknown) {
        setNotice(errorMessageOf(error));
      }
    },
    [transport, scene.stem],
  );

  useEffect(() => {
    let isStillShown: boolean = true;
    setIsLoading(true);
    setLoadFailure(undefined);
    setReviewFindings([]);
    setSuggestion(undefined);
    void unsavedDrafts
      .read(scene.stem)
      .then(async (read: DraftText) => {
        if (!isStillShown) {
          return;
        }
        latestBody.current = read.body;
        setBody(read.body);
        setHasDraft(read.exists);
        if (read.exists) {
          await checkSlop(read.body);
        }
      })
      .catch((error: unknown) => {
        if (isStillShown) {
          setLoadFailure(errorMessageOf(error));
        }
      })
      .finally(() => {
        if (isStillShown) {
          setIsLoading(false);
        }
      });
    return (): void => {
      isStillShown = false;
    };
  }, [unsavedDrafts, scene.stem, draftVersion, loadAttempt, checkSlop]);

  const saveWithoutWaiting: () => Promise<boolean> = useCallback((): Promise<boolean> => {
    if (saveTimer.current !== undefined) {
      clearTimeout(saveTimer.current);
      saveTimer.current = undefined;
    }
    return unsavedDrafts.save(scene.stem);
  }, [unsavedDrafts, scene.stem]);

  useEffect(() => (): void => void saveWithoutWaiting(), [saveWithoutWaiting]);

  const save = async (): Promise<void> => {
    const text: string = latestBody.current;
    if (await saveWithoutWaiting()) {
      await checkSlop(text);
    }
  };

  const saveThen = async (leave: (scene: SceneListItem) => void): Promise<void> => {
    if (await saveWithoutWaiting()) {
      leave(scene);
    }
  };

  const changeBody = (text: string): void => {
    latestBody.current = text;
    setBody(text);
    unsavedDrafts.keep(scene, text);
    setReviewFindings([]);
    if (saveTimer.current !== undefined) {
      clearTimeout(saveTimer.current);
    }
    saveTimer.current = setTimeout(() => void save(), autosaveDelayMs);
  };

  const review = async (kind: ReviewKind): Promise<void> => {
    setReviewing(kind);
    setNotice(undefined);
    try {
      const checked: StoryboardResponsePayload<'drafts.check'> = await callRpc(transport, 'drafts.check', {
        sceneStem: scene.stem,
        kind,
        text: latestBody.current,
      });
      setReviewFindings(checked.findings);
      if (checked.findings.length === 0) {
        setNotice(`${reviewKindLabels[kind]} 검수에서 걸린 곳이 없습니다.`);
      }
    } catch (error: unknown) {
      setNotice(errorMessageOf(error));
    } finally {
      setReviewing(undefined);
    }
  };

  const requestSuggestion = async (caret: number): Promise<void> => {
    setNotice(undefined);
    try {
      const completed: StoryboardResponsePayload<'drafts.complete'> = await callRpc(transport, 'drafts.complete', {
        sceneStem: scene.stem,
        prefix: completionPrefixOf(latestBody.current, caret, completionPrefixLength),
      });
      setSuggestion(completed.text.length > 0 ? completed.text : undefined);
    } catch (error: unknown) {
      setNotice(errorMessageOf(error));
    }
  };

  const findings: DraftFinding[] = [...slopFindings, ...reviewFindings];
  const title: string = scene.title ?? scene.slug;

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={`${title} 원고`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display m-0 text-lg leading-snug text-sb-fg">{title}</h2>
          <p className="m-0 text-xs text-sb-fg-muted" role="status">
            {isGenerating ? '초안을 만드는 중입니다…' : saveStateLabels[saveState]}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            disabled={isGenerating || loadFailure !== undefined}
            onClick={() => void saveThen(props.onGenerate)}
          >
            {hasDraft ? '다시 생성' : '초안 생성'}
          </Button>
          {(Object.keys(reviewKindLabels) as ReviewKind[]).map((kind: ReviewKind) => (
            <Button
              key={kind}
              variant="secondary"
              disabled={!hasDraft || reviewing !== undefined}
              onClick={() => void review(kind)}
            >
              {reviewing === kind ? `${reviewKindLabels[kind]} 검수 중…` : `${reviewKindLabels[kind]} 검수`}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => void saveThen(props.onOpenInStudio)}>
            스튜디오에서 고치기
          </Button>
        </div>
      </header>

      {notice === undefined ? null : (
        <p className="m-0 rounded-md border border-sb-border bg-sb-bg-widget px-2.5 py-1.5 text-xs text-sb-fg">{notice}</p>
      )}

      {isLoading ? (
        <p className="m-0 text-xs text-sb-fg-muted">불러오는 중…</p>
      ) : loadFailure !== undefined ? (
        <FailureNotice
          message="원고를 읽지 못했습니다."
          reason={loadFailure}
          onRetry={() => setLoadAttempt((attempt: number): number => attempt + 1)}
        />
      ) : !hasDraft && body.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="아직 초안이 없습니다"
          description="«초안 생성»을 누르면 씬 카드와 비트로 초안을 씁니다. 직접 쓰기 시작해도 됩니다."
          action={
            <Button variant="secondary" onClick={() => setHasDraft(true)}>
              직접 쓰기
            </Button>
          }
        />
      ) : (
        <ManuscriptEditor
          text={body}
          findings={findings}
          people={people}
          suggestion={suggestion}
          isReadOnly={isGenerating}
          onChange={changeBody}
          onRequestSuggestion={(caret: number) => void requestSuggestion(caret)}
          onDismissSuggestion={() => setSuggestion(undefined)}
          onSave={() => void save()}
        />
      )}

      {findings.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="검수 결과">
          {(showsAllFindings ? findings : findings.slice(0, collapsedFindingCount)).map((finding: DraftFinding) => (
            <li
              key={`${finding.kind}:${finding.start}:${finding.end}`}
              className="rounded-md border border-sb-border bg-sb-bg-widget px-2.5 py-1.5 text-xs text-sb-fg"
            >
              <span className="text-sb-fg-muted">«{body.slice(finding.start, finding.end)}»</span> {finding.message}
              {finding.suggestion === undefined ? null : <span className="text-sb-fg-muted"> → {finding.suggestion}</span>}
            </li>
          ))}
          {findings.length > collapsedFindingCount ? (
            <li>
              <Button variant="ghost" onClick={() => setShowsAllFindings((shows: boolean): boolean => !shows)}>
                {showsAllFindings ? '접기' : `모두 보기 (${findings.length}곳)`}
              </Button>
            </li>
          ) : null}
        </ul>
      )}

      <p className="m-0 text-xs text-sb-fg-muted">
        Ctrl+Space 로 이어 쓸 문장을 제안받고, Tab 으로 받습니다. 고친 글은 잠시 뒤 저장됩니다(⌘S 로 바로 저장).
      </p>
    </section>
  );
}
