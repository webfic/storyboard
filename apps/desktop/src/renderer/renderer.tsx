import React from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { StoryboardScreens, type StoryboardWork } from '@storyboard/story-ui';

import { PreloadRpcTransport } from '@/renderer/preloadRpcTransport';
import './theme.css';

function readWork(value: unknown): StoryboardWork | null {
  const fields: Record<string, unknown> =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return typeof fields.title === 'string' ? { title: fields.title, needsSetup: fields.needsSetup === true } : null;
}

async function mount(): Promise<void> {
  const rootElement: HTMLElement | null = document.getElementById('root');
  if (rootElement === null) {
    throw new Error('Root element not found');
  }

  const work: StoryboardWork | null = readWork(await window.storyboardHost.readCurrentWork());
  const root: Root = createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <StoryboardScreens
        transport={new PreloadRpcTransport(window.storyboardHost)}
        work={work}
        onWindowLeaving={window.storyboardHost.onWindowLeaving}
      />
    </React.StrictMode>,
  );
}

void mount();
