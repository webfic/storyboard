import clsx from 'clsx';
import { Clapperboard, PanelRightOpen } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import type { ManuscriptPerson } from '#ui/components/desk/ManuscriptEditor';
import { ManuscriptPane } from '#ui/components/desk/ManuscriptPane';
import { RunDrawer } from '#ui/components/desk/RunDrawer';
import { ScenePicker, SceneOutline, type SceneOutlineProps } from '#ui/components/desk/SceneOutline';
import { EmptyState } from '#ui/components/ui/EmptyState';
import { FailureNotice } from '#ui/components/ui/failureNotice';
import { parseUsageChangedPayload } from '#ui/lib/messaging';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { groupScenesByChapter, type SceneChapterGroup } from '#ui/lib/sceneChapters';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';
import type {
  SceneListItem,
  SidebarCardSummary,
  StoryboardEventMessage,
  UsageSummaryByEntity,
} from '#ui/lib/types';
import type { UnsavedDrafts } from '#ui/lib/unsavedDrafts';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

export interface DeskScreenProps {
  readonly hasWork: boolean;
  readonly unsavedDrafts: UnsavedDrafts;
  readonly onOpenInStudio: (scene: SceneListItem) => void;
}

interface DeskData {
  readonly scenes: readonly SceneListItem[];
  readonly chapters: StoryboardResponsePayload<'scenes.chapters'>['chapters'];
  readonly people: readonly ManuscriptPerson[];
}

const emptyDesk: DeskData = { scenes: [], chapters: [], people: [] };
const drawerKeepsItsRunWhenTheDeskReshapes: string = 'run-drawer';

function personOf(card: SidebarCardSummary): ManuscriptPerson {
  return { name: card.name, summary: card.description ?? '' };
}

export function DeskScreen({ hasWork, unsavedDrafts, onOpenInStudio }: DeskScreenProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [data, setData] = useState<DeskData | undefined>(undefined);
  const [usage, setUsage] = useState<UsageSummaryByEntity>(() => parseUsageChangedPayload(undefined));
  const [selectedStem, setSelectedStem] = useState<string | undefined>(undefined);
  const [generatingStem, setGeneratingStem] = useState<string | undefined>(undefined);
  const [draftVersion, setDraftVersion] = useState<number>(0);
  const [listVersion, setListVersion] = useState<number>(0);
  const [loadFailure, setLoadFailure] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!hasWork) {
      setData(emptyDesk);
      return;
    }
    let isStillShown: boolean = true;
    setLoadFailure(undefined);
    void Promise.all([
      callRpc<StoryboardResponsePayload<'scenes.list'>>(transport, 'scenes.list', {}),
      callRpc<StoryboardResponsePayload<'scenes.chapters'>>(transport, 'scenes.chapters', {}),
      callRpc<StoryboardResponsePayload<'cards.list'>>(transport, 'cards.list', { type: 'character' }),
      callRpc<unknown>(transport, 'usage.read', {}),
    ])
      .then(([listed, chaptered, characters, usageRead]) => {
        if (!isStillShown) {
          return;
        }
        setData({ scenes: listed.scenes, chapters: chaptered.chapters, people: characters.cards.map(personOf) });
        setUsage(parseUsageChangedPayload(usageRead));
      })
      .catch((error: unknown) => {
        if (isStillShown) {
          setLoadFailure(error instanceof Error ? error.message : String(error));
        }
      });
    return (): void => {
      isStillShown = false;
    };
  }, [transport, hasWork, listVersion]);

  const receiveHostMessage: (message: unknown) => void = useCallback((message: unknown): void => {
    const event: StoryboardEventMessage = message as StoryboardEventMessage;
    if (event.type !== 'event') {
      return;
    }
    if (event.method === 'scenes.listChanged' || event.method === 'cards.listChanged') {
      setListVersion((version: number): number => version + 1);
    } else if (event.method === 'usage.changed') {
      setUsage(parseUsageChangedPayload(event.payload));
    }
  }, []);
  useHostMessages(receiveHostMessage);

  const groups: SceneChapterGroup[] = useMemo(
    () => groupScenesByChapter(data?.scenes ?? [], data?.chapters ?? []),
    [data],
  );
  const selected: SceneListItem | undefined =
    data?.scenes.find((scene: SceneListItem): boolean => scene.stem === selectedStem) ?? data?.scenes[0];

  const generate = async (scene: SceneListItem): Promise<void> => {
    setGeneratingStem(scene.stem);
    setFailure(undefined);
    try {
      await callRpc(transport, 'scenes.generateDraft', { uri: scene.sceneUri });
      setDraftVersion((version: number): number => version + 1);
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
    } finally {
      setGeneratingStem(undefined);
    }
  };

  const loadFailureNotice: React.ReactElement | null =
    loadFailure === undefined ? null : (
      <FailureNotice
        message="작품을 읽지 못했습니다."
        reason={loadFailure}
        onRetry={(): void => setListVersion((version: number): number => version + 1)}
      />
    );

  if (data === undefined) {
    return loadFailureNotice === null ? (
      <p className="m-0 p-4 text-xs text-sb-fg-muted">불러오는 중…</p>
    ) : (
      <div className="p-4">{loadFailureNotice}</div>
    );
  }

  const drawer: React.ReactElement = isDrawerOpen ? (
    <RunDrawer
      key={drawerKeepsItsRunWhenTheDeskReshapes}
      scenes={data.scenes}
      selectedStem={selected?.stem}
      onSelectScene={(stem: string): void => setSelectedStem(stem)}
      onClose={(): void => setIsDrawerOpen(false)}
    />
  ) : (
    <DrawerHandle key={drawerKeepsItsRunWhenTheDeskReshapes} onOpen={(): void => setIsDrawerOpen(true)} />
  );

  if (selected === undefined) {
    return (
      <div className={clsx('grid min-h-0 gap-4 p-4', hasWork && deskColumnClasses(isDrawerOpen, { hasOutline: false }))}>
        <div className="flex min-w-0 flex-col gap-3">
          {loadFailureNotice}
          <EmptyState
            icon={Clapperboard}
            title={hasWork ? '아직 씬이 없습니다' : '열린 작품이 없습니다'}
            description={
              hasWork
                ? '스튜디오에서 설명 한 줄로 씬을 만들거나, 서랍의 장편 실행으로 장 계획과 씬을 만드세요.'
                : '«파일 › 작품 열기…»로 작품 폴더를 고르세요.'
            }
          />
        </div>
        {hasWork ? drawer : null}
      </div>
    );
  }

  const outlineProps: SceneOutlineProps = {
    groups,
    selectedStem: selected.stem,
    usage,
    onSelect: (stem: string): void => setSelectedStem(stem),
  };

  return (
    <div className={clsx('grid min-h-0 gap-4 p-4', deskColumnClasses(isDrawerOpen, { hasOutline: true }))}>
      <aside className="hidden min-w-0 md:block">
        <SceneOutline {...outlineProps} />
      </aside>
      <div className="md:hidden">
        <ScenePicker {...outlineProps} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {loadFailureNotice}
        {failure === undefined ? null : (
          <p role="alert" className="m-0 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error">
            {failure}
          </p>
        )}
        <ManuscriptPane
          key={selected.stem}
          scene={selected}
          people={data.people}
          draftVersion={draftVersion}
          isGenerating={generatingStem === selected.stem}
          unsavedDrafts={unsavedDrafts}
          onGenerate={(scene: SceneListItem) => void generate(scene)}
          onOpenInStudio={onOpenInStudio}
        />
      </div>
      {drawer}
    </div>
  );
}

function deskColumnClasses(isDrawerOpen: boolean, { hasOutline }: { readonly hasOutline: boolean }): string {
  if (!hasOutline) {
    return isDrawerOpen ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : 'lg:grid-cols-[minmax(0,1fr)_2.5rem]';
  }
  return isDrawerOpen
    ? 'md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)_20rem]'
    : 'md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)_2.5rem]';
}

function DrawerHandle({ onOpen }: { readonly onOpen: () => void }): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sb-border bg-sb-bg-widget px-2.5 py-2 text-xs text-sb-fg-muted outline-none hover:border-sb-border-focus hover:text-sb-fg focus-visible:ring-1 focus-visible:ring-sb-border-focus md:col-span-2 lg:col-span-1 lg:flex-col lg:justify-start lg:px-0 lg:py-3"
    >
      <PanelRightOpen size={16} aria-hidden />
      <span className="lg:[writing-mode:vertical-rl]">장편 실행 서랍</span>
    </button>
  );
}
