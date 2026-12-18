import clsx from 'clsx';
import { BookUser, FileText, MessagesSquare, Play, Settings } from 'lucide-react';
import type { AiProviderStatus } from '@storyboard/story-contracts';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import React, { useEffect, useState } from 'react';

import { CodexScreen } from '#ui/components/codex/CodexScreen';
import { DeskScreen } from '#ui/components/desk/DeskScreen';
import { RunScreen } from '#ui/components/desk/RunScreen';
import { SettingsView } from '#ui/components/settings/SettingsView';
import { FirstRunScreen } from '#ui/components/setup/FirstRunScreen';
import { NewWorkWizard } from '#ui/components/setup/NewWorkWizard';
import { StudioSidebar } from '#ui/components/sidebar/StudioSidebar';
import { hasSkippedKeyStepInThisWindow, rememberSkippedKeyStepWhereStorageIsAllowed } from '#ui/lib/keyStepMemory';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { ScreenTransportContext, useScreenTransport } from '#ui/lib/screenTransport';
import type { SceneListItem, SidebarCardSummary, StudioTarget } from '#ui/lib/types';

export interface StoryboardWork {
  readonly title: string;
  readonly needsSetup?: boolean;
}

type ScreenTab = 'desk' | 'cards' | 'run' | 'studio' | 'settings';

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

const phoneTabs: readonly ScreenTabEntry[] = [
  { id: 'desk', label: '원고', Icon: FileText },
  { id: 'cards', label: '설정집', Icon: BookUser },
  { id: 'run', label: '실행', Icon: Play },
  { id: 'studio', label: '스튜디오', Icon: MessagesSquare },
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
      <SetupGate work={work} />
    </ScreenTransportContext.Provider>
  );
}

type SetupCheck =
  | { readonly kind: 'checking' }
  | { readonly kind: 'needs-key'; readonly providers: readonly AiProviderStatus[] }
  | { readonly kind: 'ready' };

const setupReady: SetupCheck = { kind: 'ready' };

function SetupGate({ work }: { readonly work: StoryboardWork | null }): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [check, setCheck] = useState<SetupCheck>({ kind: 'checking' });

  useEffect(() => {
    let isStillShown: boolean = true;
    const showScreensWhenSettingsCannotBeRead = (): void => {
      if (isStillShown) {
        setCheck(setupReady);
      }
    };
    void callRpc<StoryboardResponsePayload<'settings.read'>>(transport, 'settings.read', {})
      .then((settings: StoryboardResponsePayload<'settings.read'>) => {
        if (isStillShown) {
          const isKeyNeeded: boolean = !settings.isDefaultProviderConfigured && !hasSkippedKeyStepInThisWindow();
          setCheck(isKeyNeeded ? { kind: 'needs-key', providers: settings.providers } : setupReady);
        }
      })
      .catch(showScreensWhenSettingsCannotBeRead);
    return (): void => {
      isStillShown = false;
    };
  }, [transport]);

  if (check.kind === 'checking') {
    return <p className="m-0 p-4 text-xs text-sb-fg-muted">불러오는 중…</p>;
  }
  if (check.kind === 'needs-key') {
    return (
      <FirstRunScreen
        providers={check.providers}
        onReady={() => setCheck(setupReady)}
        onSkip={() => {
          rememberSkippedKeyStepWhereStorageIsAllowed();
          setCheck(setupReady);
        }}
      />
    );
  }
  if (work?.needsSetup === true) {
    return <NewWorkWizard folderName={work.title} />;
  }
  return <ScreenFrame work={work} />;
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
  const [deskStem, setDeskStem] = useState<string | undefined>(undefined);
  const title: string = work?.title ?? untitledWorkTitle;

  const openInStudio = (next: StudioTarget): void => {
    setTarget(next);
    setTab('studio');
  };

  const openOnDesk = (stem: string): void => {
    setDeskStem(stem);
    setTab('desk');
  };

  return (
    <div className="flex min-h-screen flex-col bg-sb-bg-sidebar text-sb-fg">
      <header className="flex flex-wrap items-center gap-2 border-b border-sb-border px-3 py-2">
        <span className="font-display mr-2 truncate text-base text-sb-fg">{title}</span>
        <nav className="hidden flex-wrap gap-1 md:flex" aria-label="화면">
          {workTabs.map((entry: ScreenTabEntry) => (
            <TabButton key={entry.id} entry={entry} isCurrent={tab === entry.id} onSelect={setTab} />
          ))}
        </nav>
        <span className="flex-1" />
        <TabButton entry={settingsTab} isCurrent={tab === 'settings'} onSelect={setTab} />
      </header>
      <section className="min-w-0 flex-1">
        {tab === 'desk' ? (
          <DeskScreen
            hasWork={work !== null}
            initialStem={deskStem}
            onOpenInStudio={(scene) => openInStudio(targetOfScene(scene))}
          />
        ) : null}
        {tab === 'run' ? <RunScreen onOpenScene={openOnDesk} /> : null}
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
      <nav
        className="sticky bottom-0 z-10 grid grid-cols-4 border-t border-sb-border bg-sb-bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="아래 탭"
      >
        {phoneTabs.map((entry: ScreenTabEntry) => (
          <PhoneTabButton key={entry.id} entry={entry} isCurrent={tab === entry.id} onSelect={setTab} />
        ))}
      </nav>
    </div>
  );
}

function PhoneTabButton({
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
        'flex cursor-pointer flex-col items-center gap-0.5 border-0 border-t-2 bg-transparent px-1 pb-2 pt-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-sb-border-focus',
        isCurrent ? 'border-sb-border-focus text-sb-fg' : 'border-transparent text-sb-fg-muted',
      )}
      onClick={() => onSelect(id)}
    >
      <Icon size={20} aria-hidden />
      {label}
    </button>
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
