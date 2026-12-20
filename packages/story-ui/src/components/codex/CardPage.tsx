import type { CardViewLine, CardViewSection } from '@storyboard/story-contracts';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import React, { useEffect, useState } from 'react';

import { Button } from '#ui/components/ui/Button';
import { FailureNotice } from '#ui/components/ui/failureNotice';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useScreenTransport } from '#ui/lib/screenTransport';
import type { SidebarCardSummary } from '#ui/lib/types';

type CardViewPayload = NonNullable<StoryboardResponsePayload<'cards.view'>['view']>;
type CardEdit = 'none' | 'rename' | 'remove';

export interface CardPageProps {
  readonly slug: string;
  readonly summary: SidebarCardSummary | undefined;
  readonly version: number;
  readonly onOpenInStudio: (card: SidebarCardSummary) => void;
  readonly onRenamed: (slug: string) => void;
  readonly onRemoved: () => void;
}

const kindLabels: Readonly<Record<CardViewPayload['kind'], string>> = {
  character: '인물',
  background: '배경',
  narrator: '서술자',
};

const slugPattern: RegExp = /^[a-z0-9][a-z0-9-]*$/;

export function CardPage({
  slug,
  summary,
  version,
  onOpenInStudio,
  onRenamed,
  onRemoved,
}: CardPageProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [view, setView] = useState<CardViewPayload | null | undefined>(undefined);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [edit, setEdit] = useState<CardEdit>('none');
  const [newSlug, setNewSlug] = useState<string>(slug);
  const [loadFailure, setLoadFailure] = useState<string | undefined>(undefined);
  const [loadAttempt, setLoadAttempt] = useState<number>(0);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);

  useEffect(() => {
    let isStillShown: boolean = true;
    setLoadFailure(undefined);
    void Promise.all([
      callRpc<StoryboardResponsePayload<'cards.view'>>(transport, 'cards.view', { slug }),
      callRpc<StoryboardResponsePayload<'cards.pending.list'>>(transport, 'cards.pending.list', {
        slug,
      }),
    ])
      .then(([viewed, pending]) => {
        if (isStillShown) {
          setView(viewed.view ?? null);
          setPendingCount(pending.ok ? pending.changes.length : 0);
        }
      })
      .catch((error: unknown) => {
        if (isStillShown) {
          setLoadFailure(error instanceof Error ? error.message : String(error));
        }
      });
    return (): void => {
      isStillShown = false;
    };
  }, [transport, slug, version, loadAttempt]);

  const rename = async (): Promise<void> => {
    if (summary === undefined) {
      return;
    }
    setFailure(undefined);
    try {
      const renamed: StoryboardResponsePayload<'cards.rename'> = await callRpc(
        transport,
        'cards.rename',
        {
          type: summary.type,
          fromSlug: slug,
          toSlug: newSlug.trim(),
        },
      );
      setEdit('none');
      setNotice(
        `이름을 ${renamed.slug}(으)로 바꿨습니다. 이 이름을 쓰던 곳 ${renamed.rewrittenCount}군데를 함께 고쳤습니다.`,
      );
      onRenamed(renamed.slug);
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
    }
  };

  const remove = async (): Promise<void> => {
    if (summary === undefined) {
      return;
    }
    setFailure(undefined);
    try {
      await callRpc(transport, 'cards.delete', { uri: summary.uri });
      onRemoved();
    } catch (error: unknown) {
      setEdit('none');
      setFailure(error instanceof Error ? error.message : String(error));
    }
  };

  const isCardUnread: boolean = loadFailure !== undefined || view === null;
  const loadFailureNotice: React.ReactElement | null = isCardUnread ? (
    <FailureNotice
      message="이 카드를 읽지 못했습니다."
      {...(loadFailure === undefined ? {} : { reason: loadFailure })}
      onRetry={() => setLoadAttempt((attempt: number): number => attempt + 1)}
    />
  ) : null;

  if (view === undefined || view === null) {
    return loadFailureNotice ?? <p className="m-0 text-xs text-sb-fg-muted">불러오는 중…</p>;
  }

  const isEditable: boolean = summary !== undefined;
  const isNewSlugValid: boolean = slugPattern.test(newSlug.trim()) && newSlug.trim() !== slug;

  return (
    <article aria-label={`${view.name} 카드`} className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-xs text-sb-fg-muted">
            {kindLabels[view.kind]} · {view.slug}
          </p>
          <h2 className="font-display m-0 text-2xl leading-snug text-sb-fg">{view.name}</h2>
          {view.facts.length === 0 ? null : (
            <p className="m-0 mt-1 text-sm text-sb-fg-muted">{view.facts.join(' · ')}</p>
          )}
        </div>
        {isEditable && summary !== undefined ? (
          <span className="flex flex-wrap gap-1.5">
            <Button onClick={() => onOpenInStudio(summary)}>스튜디오에서 고치기</Button>
            <Button
              variant="secondary"
              onClick={() => setEdit(edit === 'rename' ? 'none' : 'rename')}
            >
              이름 바꾸기
            </Button>
            <Button
              variant="secondary"
              onClick={() => setEdit(edit === 'remove' ? 'none' : 'remove')}
            >
              지우기
            </Button>
          </span>
        ) : null}
      </header>

      {pendingCount > 0 && summary !== undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sb-border-focus px-3 py-2">
          <span className="text-xs text-sb-fg">
            기다리는 제안 {pendingCount}건이 있습니다 (스튜디오·인터뷰·노트에서 온 것).
          </span>
          <Button variant="ghost" onClick={() => onOpenInStudio(summary)}>
            스튜디오에서 보기
          </Button>
        </div>
      ) : null}

      {edit === 'rename' ? (
        <form
          className="flex flex-col gap-2 rounded-md border border-sb-border p-3"
          onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            void rename();
          }}
        >
          <label className="flex flex-col gap-1 text-xs text-sb-fg-muted">
            새 이름 (영문 소문자·숫자·하이픈)
            <input
              value={newSlug}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setNewSlug(event.target.value)
              }
              className="rounded border border-sb-border bg-sb-bg-input px-2 py-1.5 text-sm text-sb-fg-input outline-none focus:border-sb-border-focus"
            />
          </label>
          <p className="m-0 text-xs text-sb-fg-muted">
            씬과 다른 카드가 이 카드를 부르는 이름입니다. 바꾸면 이 이름을 쓰던 곳도 함께 고칩니다.
          </p>
          <span className="flex gap-1.5">
            <Button type="submit" disabled={!isNewSlugValid}>
              바꾸기
            </Button>
            <Button variant="secondary" onClick={() => setEdit('none')}>
              그만두기
            </Button>
          </span>
        </form>
      ) : null}

      {edit === 'remove' ? (
        <div
          role="alertdialog"
          aria-label="카드 지우기"
          className="flex flex-col gap-2 rounded-md border border-sb-fg-error p-3"
        >
          <p className="m-0 text-sm text-sb-fg">
            {view.name} 카드를 지울까요? 이 카드가 나오는 씬이 있으면 지우지 않고 알려 드립니다.
          </p>
          <span className="flex gap-1.5">
            <Button onClick={() => void remove()}>지우기</Button>
            <Button variant="secondary" onClick={() => setEdit('none')}>
              그만두기
            </Button>
          </span>
        </div>
      ) : null}

      {loadFailureNotice}
      {failure === undefined ? null : (
        <p
          role="alert"
          className="m-0 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error"
        >
          {failure}
        </p>
      )}
      {notice === undefined ? null : (
        <p role="status" className="m-0 text-xs text-sb-fg">
          {notice}
        </p>
      )}

      {view.sections.length === 0 ? (
        <p className="m-0 text-sm text-sb-fg-muted">
          아직 적힌 내용이 없습니다. 스튜디오나 인터뷰로 채워 보세요.
        </p>
      ) : (
        view.sections.map((section: CardViewSection) => (
          <section key={section.id} aria-label={section.label} className="flex flex-col gap-1.5">
            <h3 className="m-0 text-xs font-semibold text-sb-fg-muted">{section.label}</h3>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {section.lines.map((line: CardViewLine, lineIndex: number) => (
                <li
                  key={`${section.id}-${lineIndex}`}
                  className="text-sm leading-relaxed text-sb-fg"
                >
                  {line.label === undefined ? null : (
                    <span className="text-sb-fg-muted">{line.label} · </span>
                  )}
                  {line.text}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </article>
  );
}
