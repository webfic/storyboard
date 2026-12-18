import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clapperboard,
  FolderPlus,
  type LucideIcon,
} from 'lucide-react';
import React, { useCallback, useState } from 'react';

import {
  parseSidebarScenesInitialData,
  parseUsageChangedPayload,
  sumUsageMap,
  usageAmountOf,
} from '#ui/lib/messaging';
import type {
  SceneListItem,
  SidebarScenesInitialData,
  StoryboardEventMessage,
  UsageAmount,
} from '#ui/lib/types';
import { formatUsageBadgeLabel, formatUsageBadgeTooltip } from '#ui/lib/costFormat';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';

import { Button } from '#ui/components/ui/Button';
import { CostBadge } from '#ui/components/ui/CostBadge';
import { EmptyState } from '#ui/components/ui/EmptyState';
import { emptyUsageAmount } from '@storyboard/story-contracts';
import type { StoryboardResponsePayload } from '@storyboard/story-rpc';

function sceneStatusPresentation(status: SceneListItem['status']): {
  readonly Icon: LucideIcon;
  readonly railClass: string;
  readonly iconClass: string;
} {
  switch (status) {
    case 'ready':
      return {
        Icon: CheckCircle2,
        railClass: 'bg-emerald-500/90',
        iconClass: 'text-emerald-500',
      };
    case 'stale':
      return {
        Icon: AlertTriangle,
        railClass: 'bg-amber-500/90',
        iconClass: 'text-amber-500',
      };
    case 'missing':
      return {
        Icon: CircleDashed,
        railClass: 'bg-sb-fg-muted/50',
        iconClass: 'text-sb-fg-muted',
      };
    default:
      return {
        Icon: CircleDashed,
        railClass: 'bg-sb-border',
        iconClass: 'text-sb-fg-muted',
      };
  }
}

export function ScenesSidebar({
  initialData,
  onOpenScene,
}: {
  readonly initialData: SidebarScenesInitialData;
  readonly onOpenScene: (scene: SceneListItem) => void;
}): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [sidebarState, setSidebarState] = useState(initialData);
  const [generatingSceneUris, setGeneratingSceneUris] = useState<ReadonlySet<string>>(
    new Set<string>(),
  );

  const receiveHostMessage: (message: unknown) => void = useCallback((message: unknown): void => {
    const eventMessage: StoryboardEventMessage = message as StoryboardEventMessage;
    if (eventMessage.type !== 'event') {
      return;
    }

    if (eventMessage.method === 'scenes.listChanged') {
      setSidebarState(parseSidebarScenesInitialData(eventMessage.payload));
      return;
    }

    if (eventMessage.method === 'usage.changed') {
      setSidebarState((prev) => ({
        ...prev,
        usage: parseUsageChangedPayload(eventMessage.payload),
      }));
    }
  }, []);
  useHostMessages(receiveHostMessage);

  const workUsage: UsageAmount = sidebarState.usage.total;
  const workUsageTooltip: string = `작품 전체 · ${formatUsageBadgeTooltip(workUsage)} · 씬 ${formatUsageBadgeLabel(sumUsageMap(sidebarState.usage.scenes))}`;
  const sceneUsage = (scene: SceneListItem): UsageAmount =>
    usageAmountOf(sidebarState.usage.scenes, scene.stem);

  const markGenerating = (sceneUri: string, isGenerating: boolean): void => {
    setGeneratingSceneUris((previous) => {
      const next: Set<string> = new Set(previous);
      if (isGenerating) {
        next.add(sceneUri);
      } else {
        next.delete(sceneUri);
      }
      return next;
    });
  };

  const generateDraft = async (scene: SceneListItem): Promise<void> => {
    markGenerating(scene.sceneUri, true);
    try {
      await callRpc(transport, 'scenes.generateDraft', { uri: scene.sceneUri });
      const listed: StoryboardResponsePayload<'scenes.list'> = await callRpc(
        transport,
        'scenes.list',
        {},
      );
      setSidebarState((prev) => ({ ...prev, scenes: [...listed.scenes] }));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      markGenerating(scene.sceneUri, false);
    }
  };

  if (!sidebarState.isStoryboardProject) {
    return (
      <main className="flex min-h-screen flex-col gap-3 bg-sb-bg-sidebar p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-sb-fg-muted">
              Storyboard
            </p>
            <h1 className="m-0 text-xl leading-snug text-sb-fg">{sidebarState.title}</h1>
          </div>
          <CostBadge usage={emptyUsageAmount()} className="shrink-0" />
        </div>
        <EmptyState
          icon={FolderPlus}
          title="아직 Storyboard 작품이 아닙니다"
          description="작품 폴더(.storyboard, character, background, scene, draft)를 열면 여기서 씬을 관리할 수 있습니다."
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col gap-3 bg-sb-bg-sidebar p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 text-xs font-semibold uppercase tracking-wide text-sb-fg-muted">
            Storyboard
          </p>
          <h1 className="m-0 text-xl leading-snug text-sb-fg">{sidebarState.title}</h1>
        </div>
        <CostBadge usage={workUsage} tooltip={workUsageTooltip} className="shrink-0" />
      </div>

      {sidebarState.scenes.length === 0 ? (
        <EmptyState
          icon={Clapperboard}
          title="아직 씬이 없습니다"
          description="스튜디오에서 설명 한 줄로 씬을 만들 수 있습니다."
        />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label="Scene list">
          {sidebarState.scenes.map((scene) => {
            const { Icon, railClass, iconClass } = sceneStatusPresentation(scene.status);
            const isGenerating: boolean = generatingSceneUris.has(scene.sceneUri);
            return (
              <li
                key={scene.sceneUri}
                className="overflow-hidden rounded-xl border border-sb-border bg-sb-bg-widget shadow-cardRest transition hover:border-sb-border-focus hover:shadow-cardHover"
              >
                <div className="flex min-h-[4.25rem] min-w-0">
                  <div className={`w-1 shrink-0 ${railClass}`} aria-hidden />
                  <div className="flex min-w-0 flex-1 flex-col gap-2 p-2.5 pl-3">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 shrink-0" title={scene.status}>
                        <Icon className={`h-4 w-4 ${iconClass}`} aria-hidden />
                      </span>
                      <button
                        className="min-w-0 flex-1 cursor-pointer rounded-md border border-transparent bg-transparent p-0 text-left text-sb-fg outline-none hover:underline focus-visible:ring-1 focus-visible:ring-sb-border-focus"
                        type="button"
                        onClick={() => onOpenScene(scene)}
                      >
                        <span className="block font-semibold leading-snug">
                          {scene.title ?? scene.slug}
                        </span>
                        <span className="mt-0.5 block truncate text-sm text-sb-fg-muted">
                          {scene.stem}.txt
                        </span>
                      </button>
                      {scene.outlineStale ? (
                        <span
                          className="shrink-0 self-start rounded-full border border-amber-500/60 px-1.5 py-0.5 text-[10px] font-medium text-amber-500"
                          title="아웃라인(chapters.yaml)이 이 씬보다 최신입니다. 시드·초안이 계획과 어긋날 수 있습니다."
                        >
                          outline
                        </span>
                      ) : null}
                      <CostBadge usage={sceneUsage(scene)} className="shrink-0 self-start" />
                    </div>
                    <div className="flex flex-wrap gap-1.5 pl-7">
                      <Button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => void generateDraft(scene)}
                      >
                        {isGenerating ? 'Generating…' : 'Generate'}
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
