import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import clsx from 'clsx';
import { BookUser } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { CardPage } from '#ui/components/codex/CardPage';
import { RelationGraph } from '#ui/components/codex/RelationGraph';
import { CostBadge } from '#ui/components/ui/CostBadge';
import { EmptyState } from '#ui/components/ui/EmptyState';
import { FailureNotice } from '#ui/components/ui/failureNotice';
import {
  groupCharacterCardsByRole,
  type CharacterSidebarSection,
} from '#ui/lib/characterSidebarGroups';
import { parseUsageChangedPayload, sumUsageMap, usageAmountOf } from '#ui/lib/messaging';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';
import type {
  SidebarCardSummary,
  StoryboardEventMessage,
  UsageAmount,
  UsageSummaryByEntity,
} from '#ui/lib/types';

type CodexShelf = 'character' | 'background' | 'narrator' | 'relations';
type RelationGraphData = StoryboardResponsePayload<'cards.relations'>;
type Narrator = StoryboardResponsePayload<'cards.narrators'>['narrators'][number];

export interface CodexScreenProps {
  readonly hasWork: boolean;
  readonly onOpenInStudio: (card: SidebarCardSummary) => void;
}

interface ShelfEntry {
  readonly id: CodexShelf;
  readonly label: string;
}

interface ShelfItem {
  readonly slug: string;
  readonly name: string;
  readonly description?: string;
  readonly summary?: SidebarCardSummary;
}

interface ShelfGroup {
  readonly title?: string;
  readonly items: readonly ShelfItem[];
}

interface CodexData {
  readonly characters: readonly SidebarCardSummary[];
  readonly backgrounds: readonly SidebarCardSummary[];
  readonly narrators: readonly Narrator[];
  readonly graph: RelationGraphData;
}

const shelves: readonly ShelfEntry[] = [
  { id: 'character', label: '인물' },
  { id: 'background', label: '배경' },
  { id: 'narrator', label: '서술자' },
  { id: 'relations', label: '관계도' },
];

const emptyShelfNotes: Readonly<Record<Exclude<CodexShelf, 'relations'>, string>> = {
  character:
    '스튜디오에서 설명 한 줄로 인물 카드를 만들거나, 장편 실행이 아웃라인에서 인물을 뽑게 하세요.',
  background: '스튜디오에서 설명 한 줄로 배경 카드를 만드세요.',
  narrator:
    '이름 붙은 서술자가 필요하면 스튜디오에서 서술자 카드를 만드세요. 없으면 작품의 시점 설정을 따릅니다.',
};

export function CodexScreen({ hasWork, onOpenInStudio }: CodexScreenProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [shelf, setShelf] = useState<CodexShelf>('character');
  const [data, setData] = useState<CodexData | undefined>(undefined);
  const [usage, setUsage] = useState<UsageSummaryByEntity>(() =>
    parseUsageChangedPayload(undefined),
  );
  const [selectedSlug, setSelectedSlug] = useState<string | undefined>(undefined);
  const [version, setVersion] = useState<number>(0);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!hasWork) {
      return;
    }
    let isStillShown: boolean = true;
    setFailure(undefined);
    void Promise.all([
      callRpc<StoryboardResponsePayload<'cards.list'>>(transport, 'cards.list', {
        type: 'character',
      }),
      callRpc<StoryboardResponsePayload<'cards.list'>>(transport, 'cards.list', {
        type: 'location',
      }),
      callRpc<StoryboardResponsePayload<'cards.narrators'>>(transport, 'cards.narrators', {}),
      callRpc<RelationGraphData>(transport, 'cards.relations', {}),
      callRpc<unknown>(transport, 'usage.read', {}),
    ])
      .then(([characters, backgrounds, narrators, graph, usageRead]) => {
        if (!isStillShown) {
          return;
        }
        setData({
          characters: characters.cards,
          backgrounds: backgrounds.cards,
          narrators: narrators.narrators,
          graph,
        });
        setUsage(parseUsageChangedPayload(usageRead));
      })
      .catch((error: unknown) => {
        if (isStillShown) {
          setFailure(error instanceof Error ? error.message : String(error));
        }
      });
    return (): void => {
      isStillShown = false;
    };
  }, [transport, hasWork, version]);

  const receiveHostMessage: (message: unknown) => void = useCallback((message: unknown): void => {
    const event: StoryboardEventMessage = message as StoryboardEventMessage;
    if (event.type !== 'event') {
      return;
    }
    if (event.method === 'cards.listChanged') {
      setVersion((current: number): number => current + 1);
    } else if (event.method === 'usage.changed') {
      setUsage(parseUsageChangedPayload(event.payload));
    }
  }, []);
  useHostMessages(receiveHostMessage);

  const groups: readonly ShelfGroup[] = useMemo(() => shelfGroupsOf(shelf, data), [shelf, data]);
  const items: readonly ShelfItem[] = groups.flatMap((group: ShelfGroup) => group.items);
  const selected: ShelfItem | undefined =
    items.find((item: ShelfItem): boolean => item.slug === selectedSlug) ?? items[0];

  if (!hasWork) {
    return (
      <div className="p-4">
        <EmptyState
          icon={BookUser}
          title="열린 작품이 없습니다"
          description="«파일 › 작품 열기…»로 작품 폴더를 고르세요."
        />
      </div>
    );
  }

  const openPerson = (slug: string): void => {
    setShelf('character');
    setSelectedSlug(slug);
  };

  return (
    <div className="flex min-h-0 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="설정집" className="flex flex-wrap gap-1.5">
          {shelves.map((entry: ShelfEntry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={shelf === entry.id}
              onClick={() => {
                setShelf(entry.id);
                setSelectedSlug(undefined);
              }}
              className={clsx(
                'cursor-pointer rounded-full border px-3 py-1 text-sm outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
                shelf === entry.id
                  ? 'border-sb-border-focus text-sb-fg'
                  : 'border-sb-border text-sb-fg-muted hover:text-sb-fg',
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {shelf === 'character' || shelf === 'background' ? (
          <span className="flex items-center gap-1.5 text-xs text-sb-fg-muted">
            {shelfLabelOf(shelf)} 카드 전체
            <CostBadge
              usage={sumUsageMap(shelf === 'character' ? usage.characters : usage.backgrounds)}
            />
          </span>
        ) : null}
      </div>

      {failure === undefined ? null : (
        <FailureNotice
          message="설정집을 읽지 못했습니다."
          reason={failure}
          onRetry={() => setVersion((current: number): number => current + 1)}
        />
      )}

      {data === undefined ? (
        failure === undefined ? (
          <p className="m-0 text-xs text-sb-fg-muted">불러오는 중…</p>
        ) : null
      ) : shelf === 'relations' ? (
        <RelationGraph graph={data.graph} onOpenPerson={openPerson} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookUser}
          title={`${shelfLabelOf(shelf)} 카드가 없습니다`}
          description={emptyShelfNotes[shelf]}
        />
      ) : (
        <div className="grid min-h-0 gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
          <ShelfList
            groups={groups}
            selectedSlug={selected?.slug}
            usageOf={(item: ShelfItem) =>
              usageAmountOf(shelf === 'character' ? usage.characters : usage.backgrounds, item.slug)
            }
            hasUsage={shelf !== 'narrator'}
            onSelect={setSelectedSlug}
          />
          {selected === undefined ? null : (
            <CardPage
              key={selected.slug}
              slug={selected.slug}
              summary={selected.summary}
              version={version}
              onOpenInStudio={onOpenInStudio}
              onRenamed={(slug: string): void => {
                setSelectedSlug(slug);
                setVersion((current: number): number => current + 1);
              }}
              onRemoved={(): void => {
                setSelectedSlug(undefined);
                setVersion((current: number): number => current + 1);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ShelfList({
  groups,
  selectedSlug,
  usageOf,
  hasUsage,
  onSelect,
}: {
  readonly groups: readonly ShelfGroup[];
  readonly selectedSlug: string | undefined;
  readonly usageOf: (item: ShelfItem) => UsageAmount;
  readonly hasUsage: boolean;
  readonly onSelect: (slug: string) => void;
}): React.ReactElement {
  return (
    <nav aria-label="카드 목록" className="flex min-w-0 flex-col gap-3">
      {groups.map((group: ShelfGroup, groupIndex: number) => (
        <section key={group.title ?? `group-${groupIndex}`} className="flex flex-col gap-1.5">
          {group.title === undefined ? null : (
            <h2 className="m-0 text-xs font-semibold text-sb-fg-muted">{group.title}</h2>
          )}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {group.items.map((item: ShelfItem) => {
              const isSelected: boolean = item.slug === selectedSlug;
              return (
                <li key={item.slug}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelect(item.slug)}
                    className={clsx(
                      'flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border bg-sb-bg-widget px-2.5 py-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
                      isSelected
                        ? 'border-sb-border-focus'
                        : 'border-sb-border hover:border-sb-border-focus',
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold leading-snug text-sb-fg">
                        {item.name}
                      </span>
                      {hasUsage ? <CostBadge usage={usageOf(item)} className="shrink-0" /> : null}
                    </span>
                    {item.description === undefined ? null : (
                      <span className="line-clamp-2 text-xs leading-normal text-sb-fg-muted">
                        {item.description}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function shelfLabelOf(shelf: CodexShelf): string {
  return shelves.find((entry: ShelfEntry): boolean => entry.id === shelf)?.label ?? '';
}

function itemOf(card: SidebarCardSummary): ShelfItem {
  return {
    slug: card.id,
    name: card.name,
    summary: card,
    ...(card.description === undefined ? {} : { description: card.description }),
  };
}

function shelfGroupsOf(shelf: CodexShelf, data: CodexData | undefined): readonly ShelfGroup[] {
  if (data === undefined || shelf === 'relations') {
    return [];
  }
  if (shelf === 'character') {
    return groupCharacterCardsByRole(data.characters)
      .filter((section: CharacterSidebarSection): boolean => section.cards.length > 0)
      .map((section: CharacterSidebarSection): ShelfGroup => ({
        title: section.label,
        items: section.cards.map(itemOf),
      }));
  }
  if (shelf === 'background') {
    return [
      {
        items: [...data.backgrounds]
          .sort((left, right) => left.name.localeCompare(right.name, 'ko'))
          .map(itemOf),
      },
    ];
  }
  return [
    {
      items: data.narrators.map((narrator: Narrator): ShelfItem => ({
        slug: narrator.slug,
        name: narrator.name,
      })),
    },
  ];
}
