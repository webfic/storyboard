import React, { useEffect, useState } from 'react';

import type { WorkerConnection } from '@/ui/workerConnection';

export interface WorkShelfScreenProps {
  readonly connection: WorkerConnection;
  readonly onOpen: (folder: string) => void;
  readonly onCreate: (folder: string, title: string) => void;
  readonly onClose?: () => void;
}

const missingTitleMessage: string = '새 작품의 이름을 적어 주세요.';

export function WorkShelfScreen({ connection, onOpen, onCreate, onClose }: WorkShelfScreenProps): React.ReactElement {
  const [works, setWorks] = useState<readonly string[] | undefined>(undefined);
  const [newTitle, setNewTitle] = useState<string>('');
  const [failure, setFailure] = useState<string | undefined>(undefined);

  useEffect(() => {
    void connection
      .request({ kind: 'list-works' })
      .then(setWorks)
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)));
  }, [connection]);

  const create = async (): Promise<void> => {
    if (newTitle.trim().length === 0) {
      setFailure(missingTitleMessage);
      return;
    }
    setFailure(undefined);
    try {
      onCreate(await connection.request({ kind: 'create-work-folder', name: newTitle }), newTitle.trim());
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 bg-sb-bg-sidebar p-5 text-sb-fg">
      <header className="flex items-center justify-between gap-2">
        <h1 className="font-display m-0 text-2xl">작품</h1>
        {onClose === undefined ? null : (
          <button type="button" onClick={onClose} className="cursor-pointer rounded border-0 bg-transparent p-1 text-sm text-sb-fg-link">
            닫기
          </button>
        )}
      </header>

      {works === undefined ? (
        <p className="m-0 text-sm text-sb-fg-muted">불러오는 중…</p>
      ) : works.length === 0 ? (
        <p className="m-0 text-sm text-sb-fg-muted">이 기기에는 아직 작품이 없습니다. 아래에서 새 작품을 시작하세요.</p>
      ) : (
        <ul aria-label="작품 목록" className="m-0 flex list-none flex-col gap-2 p-0">
          {works.map((folder: string) => (
            <li key={folder}>
              <button
                type="button"
                onClick={() => onOpen(folder)}
                className="w-full cursor-pointer rounded-lg border border-sb-border bg-sb-bg-widget px-4 py-3 text-left text-base text-sb-fg hover:border-sb-border-focus"
              >
                {folder}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex flex-col gap-2 rounded-lg border border-sb-border p-4"
        onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void create();
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          새 작품 이름
          <input
            value={newTitle}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setNewTitle(event.target.value)}
            placeholder="예: 달빛 서점"
            className="rounded border border-sb-border bg-sb-bg-input px-3 py-2 text-base text-sb-fg-input outline-none focus:border-sb-border-focus"
          />
        </label>
        <button
          type="submit"
          className="cursor-pointer rounded border-0 bg-sb-bg-button px-3 py-2 text-base text-sb-fg-button"
        >
          새 작품 시작
        </button>
      </form>

      {failure === undefined ? null : (
        <p role="alert" className="m-0 rounded-md border border-sb-fg-error px-3 py-2 text-sm text-sb-fg-error">
          {failure}
        </p>
      )}
    </main>
  );
}
