import { Pencil, Sparkles, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { CostBadge } from '#ui/components/ui/CostBadge';
import { Button } from '#ui/components/ui/Button';
import { EmptyState } from '#ui/components/ui/EmptyState';
import {
  parseUsageChangedPayload,
  sumUsageMap,
  usageAmountOf,
} from '#ui/lib/messaging';
import {
  groupCharacterCardsByRole,
  type CharacterSidebarSection,
} from '#ui/lib/characterSidebarGroups';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';
import type {
  SidebarCardSummary,
  SidebarCardsInitialData,
  StoryboardEventMessage,
  UsageAmount,
} from '#ui/lib/types';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

function SidebarCardRow({
  card,
  cardUsage,
  onOpen,
  onDelete,
}: {
  readonly card: SidebarCardSummary;
  readonly cardUsage: (card: SidebarCardSummary) => UsageAmount;
  readonly onOpen: (card: SidebarCardSummary) => void;
  readonly onDelete: (card: SidebarCardSummary) => void;
}): React.ReactElement {
  return (
    <li className="group/card overflow-hidden rounded-lg border border-sb-border bg-sb-bg-widget shadow-cardRest transition hover:border-sb-border-focus hover:shadow-cardHover">
      <div className="flex min-w-0 items-start gap-2 p-2.5">
        <button
          className="min-w-0 flex-1 cursor-pointer rounded-md border border-transparent bg-transparent p-0 text-left outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus"
          type="button"
          onClick={() => onOpen(card)}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-semibold leading-snug text-sb-fg">{card.name}</span>
            <span className="shrink-0 rounded-full border border-sb-border bg-sb-bg-sidebar px-1.5 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-sb-fg-muted">
              {card.type === 'character' ? '캐릭터' : '배경'}
            </span>
          </span>
          {card.error ? (
            <span className="mt-1 block line-clamp-2 text-xs leading-normal text-sb-fg-error">
              {card.error}
            </span>
          ) : card.description ? (
            <span className="mt-1 block line-clamp-2 text-xs leading-normal text-sb-fg-muted">
              {card.description}
            </span>
          ) : null}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <CostBadge usage={cardUsage(card)} />
          <Button
            type="button"
            variant="ghost"
            className="flex h-7 w-7 items-center justify-center p-0 text-sb-fg-muted hover:text-sb-fg"
            aria-label={`${card.name} 편집`}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(card);
            }}
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="flex h-7 w-7 items-center justify-center p-0 text-sb-fg-muted hover:text-sb-fg-error"
            aria-label={`${card.name} 삭제`}
            onClick={(event) => {
              event.stopPropagation();
              onDelete(card);
            }}
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

export function CardsSidebar({
  initialData,
  onOpenCard,
}: {
  readonly initialData: SidebarCardsInitialData;
  readonly onOpenCard: (card: SidebarCardSummary) => void;
}): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [sidebarState, setSidebarState] = useState(initialData);
  const [listVersion, setListVersion] = useState<number>(0);

  const receiveHostMessage: (message: unknown) => void = useCallback((message: unknown): void => {
    const event: StoryboardEventMessage = message as StoryboardEventMessage;
    if (event.type !== 'event') {
      return;
    }

    if (event.method === 'cards.listChanged') {
      setListVersion((version: number): number => version + 1);
      return;
    }

    if (event.method === 'usage.changed') {
      setSidebarState((prev) => ({
        ...prev,
        usage: parseUsageChangedPayload(event.payload),
      }));
    }
  }, []);
  useHostMessages(receiveHostMessage);

  const refreshCards: () => Promise<void> = useCallback(async (): Promise<void> => {
    const listed: StoryboardResponsePayload<'cards.list'> = await callRpc(transport, 'cards.list', {
      type: sidebarState.type === 'character' ? 'character' : 'location',
    });
    setSidebarState((prev) => ({ ...prev, cards: [...listed.cards] }));
  }, [transport, sidebarState.type]);

  useEffect(() => {
    if (listVersion > 0) {
      void refreshCards();
    }
  }, [listVersion, refreshCards]);

  const deleteCard = async (card: SidebarCardSummary): Promise<void> => {
    if (!window.confirm(`${card.name} 카드를 지울까요?`)) {
      return;
    }

    try {
      await callRpc(transport, 'cards.delete', { uri: card.uri });
      await refreshCards();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    }
  };

  const kindLabel: '캐릭터' | '배경' = sidebarState.type === 'character' ? '캐릭터' : '배경';
  const headerUsageTotal: UsageAmount =
    sidebarState.type === 'character'
      ? sumUsageMap(sidebarState.usage.characters)
      : sumUsageMap(sidebarState.usage.backgrounds);

  const cardUsage = (card: SidebarCardSummary): UsageAmount => {
    const usageByCard: Readonly<Record<string, UsageAmount>> =
      sidebarState.type === 'character'
        ? sidebarState.usage.characters
        : sidebarState.usage.backgrounds;
    return usageAmountOf(usageByCard, card.id);
  };

  const characterSections: readonly CharacterSidebarSection[] = useMemo(
    () => (sidebarState.type === 'character' ? groupCharacterCardsByRole(sidebarState.cards) : []),
    [sidebarState.cards, sidebarState.type],
  );

  const backgroundCards: SidebarCardSummary[] = useMemo(() => {
    if (sidebarState.type !== 'background') {
      return [];
    }
    return [...sidebarState.cards].sort((left, right) => left.name.localeCompare(right.name, 'ko'));
  }, [sidebarState.cards, sidebarState.type]);

  if (!sidebarState.isStoryboardProject) {
    return (
      <main className="@container flex min-h-screen flex-col gap-3 bg-sb-bg-sidebar p-3">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-sb-fg-muted">
          Storyboard
        </p>
        <h1 className="font-display m-0 text-xl leading-snug text-sb-fg">{sidebarState.title}</h1>
        <EmptyState
          icon={Sparkles}
          title="아직 Storyboard 작품이 아닙니다"
          description="작품 폴더를 열면 캐릭터와 배경 카드를 이 목록에서 관리할 수 있습니다."
        />
      </main>
    );
  }

  return (
    <main className="@container flex min-h-screen flex-col gap-3 bg-sb-bg-sidebar p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 text-xs font-semibold uppercase tracking-wide text-sb-fg-muted">
            Storyboard
          </p>
          <h1 className="font-display m-0 text-xl leading-snug text-sb-fg">{sidebarState.title}</h1>
        </div>
        <CostBadge usage={headerUsageTotal} className="shrink-0" />
      </div>

      {sidebarState.cards.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={`${kindLabel} 카드가 없습니다`}
          description={`스튜디오에서 설명 한 줄로 ${kindLabel} 카드를 만들거나, 씬을 먼저 쓰고 Studio의 /update 로 설명만 붙여 넣어도 카드가 생깁니다.`}
        />
      ) : sidebarState.type === 'character' ? (
        <div className="flex flex-col gap-3" aria-label={`${sidebarState.title} card list`}>
          {characterSections.map((section) => (
            <details
              key={section.key}
              className="group overflow-hidden rounded-lg border border-sb-border bg-sb-bg-sidebar/80"
              open
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 transition hover:bg-sb-bg-list-hover [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="text-xs text-sb-fg-muted transition group-open:rotate-90"
                    aria-hidden
                  >
                    ›
                  </span>
                  <span className="text-sm font-semibold text-sb-fg">{section.label}</span>
                </span>
                <span className="shrink-0 rounded-full border border-sb-border bg-sb-bg-widget px-2 py-0.5 text-[0.65rem] font-medium text-sb-fg-muted">
                  {section.cards.length}
                </span>
              </summary>
              <ul className="m-0 flex list-none flex-col gap-2 border-t border-sb-border p-2">
                {section.cards.map((card) => (
                  <SidebarCardRow
                    key={card.uri}
                    card={card}
                    cardUsage={cardUsage}
                    onOpen={onOpenCard}
                    onDelete={(card) => void deleteCard(card)}
                  />
                ))}
              </ul>
            </details>
          ))}
        </div>
      ) : (
        <ul
          className="m-0 flex list-none flex-col gap-2 p-0"
          aria-label={`${sidebarState.title} card list`}
        >
          {backgroundCards.map((card) => (
            <SidebarCardRow
              key={card.uri}
              card={card}
              cardUsage={cardUsage}
              onOpen={onOpenCard}
              onDelete={(card) => void deleteCard(card)}
            />
          ))}
        </ul>
      )}
    </main>
  );
}
