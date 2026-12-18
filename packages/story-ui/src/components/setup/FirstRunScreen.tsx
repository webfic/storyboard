import { providerCatalog, type AiProviderStatus } from '@storyboard/story-contracts';
import React, { useState } from 'react';

import { Button } from '#ui/components/ui/Button';
import { sbInputClass } from '#ui/components/ui/formClasses';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useScreenTransport } from '#ui/lib/screenTransport';

export interface FirstRunScreenProps {
  readonly providers: readonly AiProviderStatus[];
  readonly onReady: () => void;
  readonly onSkip: () => void;
}

const missingKeyMessage: string = '프로바이더를 고르고 API 키를 넣어 주세요.';

function keyedProvidersOf(providers: readonly AiProviderStatus[]): AiProviderStatus[] {
  return providers.filter(
    (provider: AiProviderStatus): boolean => provider.isAvailable && providerCatalog[provider.providerId].requiresApiKey,
  );
}

export function FirstRunScreen({ providers, onReady, onSkip }: FirstRunScreenProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const keyed: AiProviderStatus[] = keyedProvidersOf(providers);
  const [providerId, setProviderId] = useState<string>(keyed[0]?.providerId ?? '');
  const [apiKey, setApiKey] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const canSave: boolean = providerId.length > 0 && apiKey.trim().length > 0 && !isSaving;

  const save = async (): Promise<void> => {
    setIsSaving(true);
    setFailure(undefined);
    try {
      await callRpc(transport, 'secrets.writeApiKey', { providerId, apiKey: apiKey.trim() });
      await callRpc(transport, 'settings.updateDefaultProvider', { providerId });
      onReady();
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
      setIsSaving(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display m-0 text-2xl text-sb-fg">AI 키 하나만 넣으면 시작할 수 있습니다</h1>
        <p className="m-0 text-sm text-sb-fg-muted">
          초안 생성, 검수, 스튜디오가 이 키로 AI 를 부릅니다. 키는 이 컴퓨터의 Storyboard 설정 폴더에만 저장되고 화면에는 다시
          나오지 않습니다. 다른 프로바이더와 모델은 나중에 «설정»에서 고릅니다.
        </p>
      </header>

      <form
        className="flex flex-col gap-4"
        onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          if (canSave) {
            void save();
          } else if (!isSaving) {
            setFailure(missingKeyMessage);
          }
        }}
      >
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1 p-0 text-sm text-sb-fg">프로바이더</legend>
          {keyed.map((provider: AiProviderStatus) => (
            <label key={provider.providerId} className="flex items-center gap-2 text-sm text-sb-fg">
              <input
                type="radio"
                name="provider"
                checked={providerId === provider.providerId}
                onChange={() => setProviderId(provider.providerId)}
              />
              {provider.displayName}
              {provider.hasApiKey ? <span className="text-xs text-sb-fg-muted">· 키 있음</span> : null}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-sm text-sb-fg">
          API 키
          <input
            className={sbInputClass}
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setApiKey(event.target.value)}
          />
        </label>

        {failure === undefined ? null : (
          <p role="alert" className="m-0 rounded-md border border-sb-fg-error px-2.5 py-1.5 text-xs text-sb-fg-error">
            {failure}
          </p>
        )}

        <footer className="flex justify-between gap-2">
          <Button variant="ghost" onClick={onSkip}>
            나중에 하기
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? '저장하는 중…' : '저장하고 시작'}
          </Button>
        </footer>
      </form>
    </main>
  );
}
