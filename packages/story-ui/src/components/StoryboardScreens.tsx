import { Clapperboard, MessagesSquare, Settings, UsersRound } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { SettingsView } from '#ui/components/settings/SettingsView';
import { CardsSidebar } from '#ui/components/sidebar/CardsSidebar';
import { ScenesSidebar } from '#ui/components/sidebar/ScenesSidebar';
import { StudioSidebar } from '#ui/components/sidebar/StudioSidebar';
import { parseUsageChangedPayload } from '#ui/lib/messaging';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { ScreenTransportContext, useScreenTransport } from '#ui/lib/screenTransport';
import type {
  SceneListItem,
  SidebarCardSummary,
  SidebarCardsInitialData,
  SidebarScenesInitialData,
  StudioTarget,
} from '#ui/lib/types';
import type { BibleSubjectKind } from '@storyboard/story-format';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

export interface StoryboardWork {
  readonly title: string;
}

type ScreenTab = 'studio' | 'cards' | 'scenes' | 'settings';

interface ScreenTabEntry {
  readonly id: ScreenTab;
  readonly label: string;
  readonly Icon: typeof Settings;
}

const screenTabs: readonly ScreenTabEntry[] = [
  { id: 'studio', label: '스튜디오', Icon: MessagesSquare },
  { id: 'cards', label: '카드', Icon: UsersRound },
  { id: 'scenes', label: '씬', Icon: Clapperboard },
  { id: 'settings', label: '설정', Icon: Settings },
];

const noTarget: StudioTarget = { kind: 'none', hasSelection: false };
const untitledWorkTitle: string = 'Storyboard';

export function StoryboardScreens({
  transport,
  work,
}: {
  readonly transport: IRpcTransport;
  readonly work: StoryboardWork | null;
}): React.ReactElement {
  return (
    <ScreenTransportContext.Provider value={transport}>
      <ScreenFrame work={work} />
    </ScreenTransportContext.Provider>
  );
}

function ScreenFrame({ work }: { readonly work: StoryboardWork | null }): React.ReactElement {
  const [tab, setTab] = useState<ScreenTab>('studio');
  const [target, setTarget] = useState<StudioTarget>(noTarget);
  const title: string = work?.title ?? untitledWorkTitle;

  const openInStudio = (next: StudioTarget): void => {
    setTarget(next);
    setTab('studio');
  };

  return (
    <div className="flex min-h-screen bg-sb-bg-sidebar text-sb-fg">
      <nav className="flex w-20 shrink-0 flex-col gap-1 border-r border-sb-border p-2" aria-label="화면">
        {screenTabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-md border px-1 py-2 text-[11px] outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus ${
              tab === id
                ? 'border-sb-border-focus bg-sb-bg-list-hover text-sb-fg'
                : 'border-transparent bg-transparent text-sb-fg-muted hover:text-sb-fg'
            }`}
            onClick={() => setTab(id)}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </button>
        ))}
      </nav>
      <section className="min-w-0 flex-1">
        {tab === 'studio' ? (
          <StudioSidebar
            key={`${target.entity?.kind ?? 'none'}:${target.entity?.key ?? ''}`}
            initialData={{ title, target }}
          />
        ) : null}
        {tab === 'cards' ? (
          <CardsTab work={work} title={title} onOpenCard={(card) => openInStudio(targetOfCard(card))} />
        ) : null}
        {tab === 'scenes' ? (
          <ScenesTab
            work={work}
            title={title}
            onOpenScene={(scene) => openInStudio(targetOfScene(scene))}
          />
        ) : null}
        {tab === 'settings' ? <SettingsView initialData={undefined} /> : null}
      </section>
    </div>
  );
}

function CardsTab({
  work,
  title,
  onOpenCard,
}: {
  readonly work: StoryboardWork | null;
  readonly title: string;
  readonly onOpenCard: (card: SidebarCardSummary) => void;
}): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [shelf, setShelf] = useState<BibleSubjectKind>('character');
  const [data, setData] = useState<SidebarCardsInitialData | null>(null);

  useEffect(() => {
    let isStillShown: boolean = true;
    const load = async (): Promise<void> => {
      const [listed, usage]: [StoryboardResponsePayload<'cards.list'>, unknown] = await Promise.all([
        callRpc<StoryboardResponsePayload<'cards.list'>>(transport, 'cards.list', {
          type: shelf === 'character' ? 'character' : 'location',
        }),
        callRpc<unknown>(transport, 'usage.read', {}),
      ]);
      if (isStillShown) {
        setData({
          type: shelf,
          title: shelf === 'character' ? `${title} · 인물` : `${title} · 배경`,
          cards: listed.cards,
          isStoryboardProject: work !== null,
          usage: parseUsageChangedPayload(usage),
        });
      }
    };
    setData(null);
    void load();
    return (): void => {
      isStillShown = false;
    };
  }, [transport, shelf, title, work]);

  return (
    <div className="flex flex-col">
      <div className="flex gap-1.5 border-b border-sb-border p-2" role="tablist" aria-label="카드 종류">
        {(['character', 'background'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={shelf === kind}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${
              shelf === kind ? 'border-sb-border-focus text-sb-fg' : 'border-sb-border text-sb-fg-muted'
            }`}
            onClick={() => setShelf(kind)}
          >
            {kind === 'character' ? '인물' : '배경'}
          </button>
        ))}
      </div>
      {data === null ? (
        <LoadingLine />
      ) : (
        <CardsSidebar key={shelf} initialData={data} onOpenCard={onOpenCard} />
      )}
    </div>
  );
}

function ScenesTab({
  work,
  title,
  onOpenScene,
}: {
  readonly work: StoryboardWork | null;
  readonly title: string;
  readonly onOpenScene: (scene: SceneListItem) => void;
}): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [data, setData] = useState<SidebarScenesInitialData | null>(null);

  useEffect(() => {
    let isStillShown: boolean = true;
    const load = async (): Promise<void> => {
      const [listed, usage]: [StoryboardResponsePayload<'scenes.list'>, unknown] = await Promise.all([
        callRpc<StoryboardResponsePayload<'scenes.list'>>(transport, 'scenes.list', {}),
        callRpc<unknown>(transport, 'usage.read', {}),
      ]);
      if (isStillShown) {
        setData({
          title,
          scenes: listed.scenes,
          isStoryboardProject: work !== null,
          usage: parseUsageChangedPayload(usage),
        });
      }
    };
    void load();
    return (): void => {
      isStillShown = false;
    };
  }, [transport, title, work]);

  return data === null ? <LoadingLine /> : <ScenesSidebar initialData={data} onOpenScene={onOpenScene} />;
}

function LoadingLine(): React.ReactElement {
  return <p className="m-0 p-3 text-xs text-sb-fg-muted">불러오는 중…</p>;
}

function targetOfCard(card: SidebarCardSummary): StudioTarget {
  const kind: 'character' | 'background' = card.type === 'character' ? 'character' : 'background';
  return {
    kind,
    hasSelection: false,
    label: card.name,
    entity: { kind, key: card.id },
    cardUri: card.uri,
  };
}

function targetOfScene(scene: SceneListItem): StudioTarget {
  return {
    kind: 'scene',
    hasSelection: false,
    label: scene.title ?? scene.slug,
    entity: { kind: 'scene', key: scene.stem },
    sceneUri: scene.sceneUri,
    draftExists: scene.draftUri !== undefined,
    ...(scene.draftUri === undefined ? {} : { draftUri: scene.draftUri }),
  };
}
