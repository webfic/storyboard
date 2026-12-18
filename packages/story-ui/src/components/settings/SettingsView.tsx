import { CheckCircle2, ListChecks, Plug, ScrollText, SlidersHorizontal, Star } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';

import { Button } from '#ui/components/ui/Button';
import { SectionHeader } from '#ui/components/ui/SectionHeader';
import { Tabs, type TabItem } from '#ui/components/ui/Tabs';
import { DefaultProviderSection } from '#ui/components/settings/DefaultProviderSection';
import { GenerationContractSection } from '#ui/components/settings/GenerationContractSection';
import { GenerationOptionsSection } from '#ui/components/settings/GenerationOptionsSection';
import { ProviderConfigCard } from '#ui/components/settings/ProviderConfigCard';
import { SettingsSummaryCards } from '#ui/components/settings/SettingsSummaryCards';
import { TaskAssignmentsSection } from '#ui/components/settings/TaskAssignmentsSection';
import {
  listSnapshotSelectableProviderIds,
  originLabel,
  parseSettingsReadSnapshot,
  type AiProviderId,
  type ConnectionTestState,
  type SettingsReadSnapshot,
} from '#ui/components/settings/settingsSnapshot';
import type { SettingsMutationOkResponsePayload } from '@storyboard/story-rpc';

interface SavedNotice {
  readonly message: string;
  readonly file?: string;
}

const savedNoticeDurationMs: number = 4000;

const settingsPanelClass: string = 'mx-auto flex w-full max-w-5xl flex-col gap-4';

interface SettingsChangedEvent {
  readonly type: 'event';
  readonly method: 'settings.changed';
  readonly payload: unknown;
}

function useStoryboardRpc(): {
  readonly callRpc: (method: string, payload: Record<string, unknown>) => Promise<unknown>;
} {
  const transport: IRpcTransport = useScreenTransport();

  const callSettingsRpc: (method: string, payload: Record<string, unknown>) => Promise<unknown> =
    useCallback(
      (method: string, payload: Record<string, unknown>): Promise<unknown> =>
        callRpc<unknown>(transport, method, payload),
      [transport],
    );

  return { callRpc: callSettingsRpc };
}

export function SettingsView({
  initialData,
}: {
  readonly initialData: unknown;
}): React.ReactElement {
  const parsedInitial: SettingsReadSnapshot | undefined = useMemo(
    () => parseSettingsReadSnapshot(initialData),
    [initialData],
  );
  const [snapshot, setSnapshot] = useState<SettingsReadSnapshot | undefined>(parsedInitial);
  const [loadError, setLoadError] = useState<string | null>(
    parsedInitial ? null : '설정을 불러오지 못했습니다.',
  );
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<SavedNotice | null>(null);
  const savedNoticeTimer: React.MutableRefObject<number | undefined> = useRef<
    ReturnType<typeof setTimeout> | undefined
  >(undefined);
  const [apiKeyDraft, setApiKeyDraft] = useState<Partial<Record<AiProviderId, string>>>({});
  const [ollamaBaseUrlDraft, setOllamaBaseUrlDraft] = useState<string | null>(null);
  const [baseUrlFocused, setBaseUrlFocused] = useState(false);
  const baseUrlFocusedRef: React.MutableRefObject<boolean> = useRef(baseUrlFocused);
  baseUrlFocusedRef.current = baseUrlFocused;
  const [connectionTest, setConnectionTest] = useState<
    Partial<Record<AiProviderId, ConnectionTestState>>
  >({});
  const [activeTabId, setActiveTabId] = useState('defaults');

  const { callRpc } = useStoryboardRpc();

  const onRpcError: (message: string) => void = useCallback((message: string): void => {
    setRpcError(message);
  }, []);

  const onSaved: (label: string, target: SettingsMutationOkResponsePayload) => void = useCallback(
    (label: string, target: SettingsMutationOkResponsePayload): void => {
      const where: string =
        target.origin === undefined ? '' : ` · ${originLabel(target.origin)} 설정에 저장됨`;
      setSavedNotice({
        message: `${label}${where}`,
        ...(target.file ? { file: target.file } : {}),
      });

      if (savedNoticeTimer.current) {
        clearTimeout(savedNoticeTimer.current);
      }

      savedNoticeTimer.current = setTimeout(() => setSavedNotice(null), savedNoticeDurationMs);
    },
    [],
  );

  useEffect(
    () => (): void => {
      if (savedNoticeTimer.current) {
        clearTimeout(savedNoticeTimer.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (snapshot) {
      return;
    }

    let isStillMounted: boolean = true;
    const readSettings = async (): Promise<void> => {
      try {
        const payload: unknown = await callRpc('settings.read', {});
        const next: SettingsReadSnapshot | undefined = parseSettingsReadSnapshot(payload);
        if (!isStillMounted) {
          return;
        }
        if (!next) {
          setLoadError('설정 응답 형식이 올바르지 않습니다.');
          return;
        }
        setSnapshot(next);
        setLoadError(null);
      } catch (error) {
        if (isStillMounted) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      }
    };
    void readSettings();

    return (): void => {
      isStillMounted = false;
    };
  }, [snapshot, callRpc]);

  const receiveSettingsChange: (message: unknown) => void = useCallback((message: unknown): void => {
    const settingsChange: SettingsChangedEvent | undefined = message as
      | SettingsChangedEvent
      | undefined;
    if (
      !settingsChange ||
      settingsChange.type !== 'event' ||
      settingsChange.method !== 'settings.changed'
    ) {
      return;
    }

    const next: SettingsReadSnapshot | undefined = parseSettingsReadSnapshot(settingsChange.payload);
    if (!next) {
      return;
    }

    setSnapshot(next);

    if (!baseUrlFocusedRef.current) {
      setOllamaBaseUrlDraft(null);
    }
  }, []);
  useHostMessages(receiveSettingsChange);

  if (loadError || !snapshot) {
    return (
      <main className="flex min-h-screen bg-sb-bg p-5">
        <div className={settingsPanelClass}>
          <SectionHeader
            eyebrow="Storyboard"
            title="설정"
            description={<span className="text-sb-fg-error">{loadError ?? '알 수 없는 오류'}</span>}
          />
        </div>
      </main>
    );
  }

  const settingsTabs: TabItem[] = [
    {
      id: 'defaults',
      label: '기본값',
      icon: Star,
      panel: (
        <DefaultProviderSection
          snapshot={snapshot}
          callRpc={callRpc}
          onRpcError={onRpcError}
          onSaved={onSaved}
        />
      ),
    },
    {
      id: 'connections',
      label: '연결',
      icon: Plug,
      panel: (
        <section className="flex flex-col gap-3" aria-label="제공자 연결">
          <SectionHeader
            title="제공자 연결"
            description="API 키, Ollama Base URL, 연결 테스트만 관리합니다. 모델 선택은 기본값 또는 태스크 탭에서 조정합니다."
          />
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {listSnapshotSelectableProviderIds(snapshot).map((providerId) => (
              <ProviderConfigCard
                key={providerId}
                providerId={providerId}
                snapshot={snapshot}
                callRpc={callRpc}
                onRpcError={onRpcError}
                onSaved={onSaved}
                apiKeyDraft={apiKeyDraft}
                setApiKeyDraft={setApiKeyDraft}
                ollamaBaseUrlDraft={ollamaBaseUrlDraft}
                setOllamaBaseUrlDraft={setOllamaBaseUrlDraft}
                baseUrlFocused={baseUrlFocused}
                setBaseUrlFocused={setBaseUrlFocused}
                connectionTest={connectionTest}
                setConnectionTest={setConnectionTest}
              />
            ))}
          </div>
        </section>
      ),
    },
    {
      id: 'tasks',
      label: '태스크',
      icon: ListChecks,
      panel: (
        <TaskAssignmentsSection
          snapshot={snapshot}
          callRpc={callRpc}
          onRpcError={onRpcError}
          onSaved={onSaved}
        />
      ),
    },
    {
      id: 'options',
      label: '옵션',
      icon: SlidersHorizontal,
      panel: (
        <GenerationOptionsSection
          snapshot={snapshot}
          callRpc={callRpc}
          onRpcError={onRpcError}
          onSaved={onSaved}
        />
      ),
    },
    {
      id: 'contract',
      label: '작품 계약',
      icon: ScrollText,
      panel: <GenerationContractSection callRpc={callRpc} onRpcError={onRpcError} />,
    },
  ];

  return (
    <main className="flex min-h-screen bg-sb-bg p-5">
      <div className={settingsPanelClass}>
        <header className="flex flex-col gap-3 border-b border-sb-border pb-4">
          <SectionHeader
            eyebrow="Storyboard"
            title="설정"
            description="AI 기본값, 연결 정보, 태스크별 덮어쓰기, 생성 옵션을 필요한 범위만 열어 관리합니다."
          />
          <SettingsSummaryCards snapshot={snapshot} onNavigate={setActiveTabId} />
          <p className="m-0 text-xs text-sb-fg-muted">
            공통 설정: <code>{snapshot.configFiles.user}</code>
            {snapshot.configFiles.workspace ? (
              <>
                {' · '}이 작품 설정: <code>{snapshot.configFiles.workspace}</code>
              </>
            ) : null}
            {' · '}CLI와 봇도 같은 파일을 읽습니다.
          </p>
        </header>

        {savedNotice ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-sb-border-focus bg-sb-bg-widget/80 px-3 py-2 text-sm text-sb-fg"
            title={savedNotice.file}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
            <span>{savedNotice.message}</span>
          </div>
        ) : null}

        {rpcError ? (
          <div className="flex items-start justify-between gap-3 rounded-md border border-sb-border-warning bg-sb-bg-widget/80 px-3 py-2 text-sm text-sb-fg">
            <span>{rpcError}</span>
            <Button type="button" variant="secondary" onClick={() => setRpcError(null)}>
              닫기
            </Button>
          </div>
        ) : null}

        <div className="rounded-lg border border-sb-border bg-sb-bg-sidebar/70 p-3">
          <Tabs items={settingsTabs} activeId={activeTabId} onActiveIdChange={setActiveTabId} />
        </div>
      </div>
    </main>
  );
}
