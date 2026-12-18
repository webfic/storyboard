import React from 'react';
import { createRoot } from 'react-dom/client';

import '#ui/lib/types';
import { CardViewer } from '#ui/components/card/CardViewer';
import {
  parseRelationGraphInitialData,
  RelationGraph,
} from '#ui/components/relation/RelationGraphView';
import { SettingsView } from '#ui/components/settings/SettingsView';
import { CardsSidebar } from '#ui/components/sidebar/CardsSidebar';
import { SidebarPlaceholder } from '#ui/components/sidebar/Placeholder';
import { ScenesSidebar } from '#ui/components/sidebar/ScenesSidebar';
import { StudioSidebar } from '#ui/components/sidebar/StudioSidebar';
import {
  parseCardViewerData,
  parseSidebarCardsInitialData,
  parseSidebarScenesInitialData,
  parseStudioInitialData,
} from '#ui/lib/messaging';
import './styles.css';

function App(): React.ReactElement {
  if (window.__STORYBOARD_VIEW__ === 'card-viewer') {
    return <CardViewer initialData={parseCardViewerData(window.__STORYBOARD_INITIAL_DATA__)} />;
  }

  if (window.__STORYBOARD_VIEW__ === 'cards-sidebar') {
    return (
      <CardsSidebar
        initialData={parseSidebarCardsInitialData(window.__STORYBOARD_INITIAL_DATA__)}
      />
    );
  }

  if (window.__STORYBOARD_VIEW__ === 'scenes-sidebar') {
    return (
      <ScenesSidebar
        initialData={parseSidebarScenesInitialData(window.__STORYBOARD_INITIAL_DATA__)}
      />
    );
  }

  if (window.__STORYBOARD_VIEW__ === 'studio-sidebar') {
    return (
      <StudioSidebar initialData={parseStudioInitialData(window.__STORYBOARD_INITIAL_DATA__)} />
    );
  }

  if (window.__STORYBOARD_VIEW__ === 'relation-graph') {
    return (
      <RelationGraph
        initialData={parseRelationGraphInitialData(window.__STORYBOARD_INITIAL_DATA__)}
      />
    );
  }

  if (window.__STORYBOARD_VIEW__ === 'settings') {
    return <SettingsView initialData={window.__STORYBOARD_INITIAL_DATA__} />;
  }

  return <SidebarPlaceholder />;
}

const rootElement: HTMLElement | null = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
