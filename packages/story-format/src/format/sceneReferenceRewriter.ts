import type { SceneFileNameParts } from '#format/format/scene';

export interface SceneRename {
  readonly from: SceneFileNameParts;
  readonly to: SceneFileNameParts;
}
