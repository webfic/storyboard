import clsx from 'clsx';
import { BookUser, FileText, MessagesSquare, Settings } from 'lucide-react';
import React, { useState } from 'react';

import { CodexScreen } from '#ui/components/codex/CodexScreen';
import { DeskScreen } from '#ui/components/desk/DeskScreen';
import { SettingsView } from '#ui/components/settings/SettingsView';
import { StudioSidebar } from '#ui/components/sidebar/StudioSidebar';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { ScreenTransportContext } from '#ui/lib/screenTransport';
import type { SceneListItem, SidebarCardSummary, StudioTarget } from '#ui/lib/types';

export interface StoryboardWork {
  readonly title: string;
}

type ScreenTab = 'desk' | 'cards' | 'studio' | 'settings';

interface ScreenTabEntry {
  readonly id: ScreenTab;
  readonly label: string;
  readonly Icon: typeof Settings;
}

const workTabs: readonly ScreenTabEntry[] = [
  { id: 'desk', label: '원고', Icon: FileText },
  { id: 'cards', label: '설정집', Icon: BookUser },
  { id: 'studio', label: '스튜디오', Icon: MessagesSquare },
];

const settingsTab: ScreenTabEntry = { id: 'settings', label: '설정', Icon: Settings };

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

function TabButton({
  entry,
  isCurrent,
  onSelect,
}: {
  readonly entry: ScreenTabEntry;
  readonly isCurrent: boolean;
  readonly onSelect: (tab: ScreenTab) => void;
}): React.ReactElement {
  const { id, label, Icon } = entry;
  return (
    <button
      type="button"
      aria-current={isCurrent ? 'page' : undefined}
      className={clsx(
        'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
        isCurrent
          ? 'border-sb-border-focus bg-sb-bg-list-hover text-sb-fg'
          : 'border-transparent bg-transparent text-sb-fg-muted hover:text-sb-fg',
      )}
      onClick={() => onSelect(id)}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

function ScreenFrame({ work }: { readonly work: StoryboardWork | null }): React.ReactElement {
  const [tab, setTab] = useState<ScreenTab>('desk');
  const [target, setTarget] = useState<StudioTarget>(noTarget);
  const title: string = work?.title ?? untitledWorkTitle;

  const openInStudio = (next: StudioTarget): void => {
    setTarget(next);
    setTab('studio');
  };

  return (
    <div className="flex min-h-screen flex-col bg-sb-bg-sidebar text-sb-fg">
      <header className="flex flex-wrap items-center gap-2 border-b border-sb-border px-3 py-2">
        <span className="font-display mr-2 truncate text-base text-sb-fg">{title}</span>
        <nav className="flex flex-wrap gap-1" aria-label="화면">
          {workTabs.map((entry: ScreenTabEntry) => (
            <TabButton key={entry.id} entry={entry} isCurrent={tab === entry.id} onSelect={setTab} />
          ))}
        </nav>
        <span className="flex-1" />
        <TabButton entry={settingsTab} isCurrent={tab === 'settings'} onSelect={setTab} />
      </header>
      <section className="min-w-0 flex-1">
        {tab === 'desk' ? (
          <DeskScreen hasWork={work !== null} onOpenInStudio={(scene) => openInStudio(targetOfScene(scene))} />
        ) : null}
        {tab === 'studio' ? (
          <StudioSidebar
            key={`${target.entity?.kind ?? 'none'}:${target.entity?.key ?? ''}`}
            initialData={{ title, target }}
          />
        ) : null}
        {tab === 'cards' ? (
          <CodexScreen hasWork={work !== null} onOpenInStudio={(card) => openInStudio(targetOfCard(card))} />
        ) : null}
        {tab === 'settings' ? <SettingsView initialData={undefined} /> : null}
      </section>
    </div>
  );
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
