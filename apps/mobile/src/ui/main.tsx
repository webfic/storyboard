import React from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { AlreadyOpenNotice } from '@/ui/AlreadyOpenNotice';
import { holdEngineForThisWindow } from '@/ui/engineWindowLock';
import { MobileApp } from '@/ui/MobileApp';
import { WorkerConnection } from '@/ui/workerConnection';
import './phone.css';

declare const storyboardKeepsOfflineShell: boolean;

const serviceWorkerPath: string = './sw.js';

function registerOfflineShell(): void {
  const canKeepOffline: boolean = 'serviceWorker' in navigator && storyboardKeepsOfflineShell;
  if (canKeepOffline) {
    void navigator.serviceWorker.register(serviceWorkerPath);
  }
}

async function mount(): Promise<void> {
  const rootElement: HTMLElement | null = document.getElementById('root');
  if (rootElement === null) {
    throw new Error('Root element not found');
  }

  const root: Root = createRoot(rootElement);
  if (!(await holdEngineForThisWindow())) {
    root.render(<AlreadyOpenNotice />);
    return;
  }

  const worker: Worker = new Worker(new URL('../worker/engineWorker.ts', import.meta.url), { type: 'module' });
  root.render(
    <React.StrictMode>
      <MobileApp connection={new WorkerConnection(worker)} />
    </React.StrictMode>,
  );
  registerOfflineShell();
}

void mount();
