import clsx from 'clsx';
import { BookUser, FileText, MessagesSquare, Settings } from 'lucide-react';
import type { AiProviderStatus } from '@storyboard/story-contracts';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import React, { useEffect, useState, useSyncExternalStore } from 'react';

import { CodexScreen } from '#ui/components/codex/CodexScreen';
import { DeskScreen } from '#ui/components/desk/DeskScreen';
import { SettingsView } from '#ui/components/settings/SettingsView';
import { FirstRunScreen } from '#ui/components/setup/FirstRunScreen';
import { NewWorkWizard } from '#ui/components/setup/NewWorkWizard';
import { StudioSidebar } from '#ui/components/sidebar/StudioSidebar';
import { FailureNotice } from '#ui/components/ui/failureNotice';
import { hasSkippedKeyStepInThisWindow, rememberSkippedKeyStepWhereStorageIsAllowed } from '#ui/lib/keyStepMemory';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { ScreenTransportContext, useScreenTransport } from '#ui/lib/screenTransport';
import type { SceneListItem, SidebarCardSummary, StudioTarget } from '#ui/lib/types';
import { UnsavedDrafts, type FailedDraftSave } from '#ui/lib/unsavedDrafts';

export interface StoryboardWork {
  readonly title: string;
  readonly needsSetup?: boolean;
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

export type WindowLeavingSubscription = (finishSaving: () => Promise<boolean>) => () => void;

interface WorkScreenProps {
  readonly work: StoryboardWork | null;
  readonly onWindowLeaving?: WindowLeavingSubscription;
}

export interface StoryboardScreensProps extends WorkScreenProps {
  readonly transport: IRpcTransport;
}

export function StoryboardScreens({ transport, ...workProps }: StoryboardScreensProps): React.ReactElement {
  return (
    <ScreenTransportContext.Provider value={transport}>
      <SetupGate {...workProps} />
    </ScreenTransportContext.Provider>
  );
}

type SetupCheck =
  | { readonly kind: 'checking' }
  | { readonly kind: 'needs-key'; readonly providers: readonly AiProviderStatus[] }
  | { readonly kind: 'ready' };

const setupReady: SetupCheck = { kind: 'ready' };

function SetupGate(workProps: WorkScreenProps): React.ReactElement {
  const { work } = workProps;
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
  return <ScreenFrame {...workProps} />;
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

function ScreenFrame({ work, onWindowLeaving }: WorkScreenProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [unsavedDrafts] = useState<UnsavedDrafts>(() => new UnsavedDrafts(transport));
  const [tab, setTab] = useState<ScreenTab>('desk');
  const [target, setTarget] = useState<StudioTarget>(noTarget);
  const title: string = work?.title ?? untitledWorkTitle;

  useEffect(() => onWindowLeaving?.(unsavedDrafts.saveAll), [onWindowLeaving, unsavedDrafts]);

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
      <FailedDraftSaves unsavedDrafts={unsavedDrafts} />
      <section className="min-w-0 flex-1">
        {tab === 'desk' ? (
          <DeskScreen
            hasWork={work !== null}
            unsavedDrafts={unsavedDrafts}
            onOpenInStudio={(scene) => openInStudio(targetOfScene(scene))}
          />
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

function FailedDraftSaves({
  unsavedDrafts,
}: {
  readonly unsavedDrafts: UnsavedDrafts;
}): React.ReactElement | null {
  const failures: readonly FailedDraftSave[] = useSyncExternalStore(
    unsavedDrafts.subscribe,
    unsavedDrafts.failedSaves,
  );
  if (failures.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1.5 px-4 pt-4">
      {failures.map(({ stem, title, reason }: FailedDraftSave) => (
        <FailureNotice
          key={stem}
          message={`«${title}»에 쓴 글을 저장하지 못했습니다. 글은 이 창에 남아 있습니다.`}
          reason={reason}
          onRetry={() => void unsavedDrafts.save(stem)}
        />
      ))}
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
