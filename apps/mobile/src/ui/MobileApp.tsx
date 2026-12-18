import type { DisposableHandle } from '@storyboard/story-contracts';
import { StoryboardScreens } from '@storyboard/story-ui';
import React, { useCallback, useEffect, useState } from 'react';

import type { OpenWorkDescription } from '@/shared/hostMessages';
import { readLastWorkFolder, rememberLastWorkFolder } from '@/ui/lastWorkMemory';
import type { WorkerConnection } from '@/ui/workerConnection';
import { WorkShelfScreen } from '@/ui/WorkShelfScreen';

type OpenState = { readonly kind: 'opening' } | { readonly kind: 'open'; readonly work: OpenWorkDescription | null };

export function MobileApp({ connection }: { readonly connection: WorkerConnection }): React.ReactElement {
  const [state, setState] = useState<OpenState>({ kind: 'opening' });
  const [isShelfShown, setIsShelfShown] = useState<boolean>(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [titleForSetup, setTitleForSetup] = useState<string | undefined>(undefined);

  const showWork: (work: OpenWorkDescription | null) => void = useCallback((work: OpenWorkDescription | null): void => {
    rememberLastWorkFolder(work?.folder ?? null);
    setState({ kind: 'open', work });
    setIsShelfShown(false);
  }, []);

  const open: (folder: string | null) => Promise<void> = useCallback(
    async (folder: string | null): Promise<void> => {
      setState({ kind: 'opening' });
      setFailure(undefined);
      try {
        showWork(await connection.request({ kind: 'open-work', folder }));
      } catch (error: unknown) {
        setFailure(error instanceof Error ? error.message : String(error));
        setState({ kind: 'open', work: null });
      }
    },
    [connection, showWork],
  );

  useEffect(() => {
    const subscription: DisposableHandle = connection.onWorkChanged(showWork);
    void open(readLastWorkFolder());
    return subscription.dispose;
  }, [connection, open, showWork]);

  if (state.kind === 'opening') {
    return <p className="m-0 p-5 text-sm text-sb-fg-muted">작품을 여는 중…</p>;
  }

  const work: OpenWorkDescription | null = state.work;
  if (work === null || isShelfShown) {
    return (
      <>
        {failure === undefined ? null : (
          <p role="alert" className="m-0 p-3 text-sm text-sb-fg-error">
            {failure}
          </p>
        )}
        <WorkShelfScreen
          connection={connection}
          onOpen={(folder: string) => void open(folder)}
          onCreate={(folder: string, title: string) => {
            setTitleForSetup(title);
            void open(folder);
          }}
          {...(work === null ? {} : { onClose: (): void => setIsShelfShown(false) })}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <nav aria-label="작품" className="flex items-center gap-2 border-b border-sb-border bg-sb-bg-sidebar px-3 py-1.5 text-sm">
        <button
          type="button"
          onClick={() => setIsShelfShown(true)}
          className="cursor-pointer rounded border-0 bg-transparent p-1 text-sb-fg-link"
        >
          ‹ 작품 목록
        </button>
      </nav>
      <StoryboardScreens
        key={`${work.folder}:${work.needsSetup ? 'setup' : 'work'}`}
        transport={connection}
        work={{ title: work.needsSetup ? (titleForSetup ?? work.title) : work.title, needsSetup: work.needsSetup }}
      />
    </div>
  );
}
