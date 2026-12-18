import React from 'react';

export function AlreadyOpenNotice(): React.ReactElement {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-3 bg-sb-bg-sidebar p-6 text-sb-fg">
      <h1 className="font-display m-0 text-2xl">다른 창에서 열려 있습니다</h1>
      <p className="m-0 text-base text-sb-fg-muted">
        Storyboard 는 이 기기에서 한 창에서만 작품을 열 수 있습니다. 다른 창(탭)을 닫고 이 창을 새로 고치세요.
      </p>
    </main>
  );
}
