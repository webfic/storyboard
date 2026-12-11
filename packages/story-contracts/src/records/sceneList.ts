export interface SceneListItem {
  stem: string;
  order: number;
  slug: string;
  id?: string;
  thread?: string;
  sceneUri: string;
  status: 'ready' | 'stale' | 'missing';
  sceneMtime: number;
  title?: string;
  draftUri?: string;
  draftMtime?: number;
  outlineStale?: boolean;
}
