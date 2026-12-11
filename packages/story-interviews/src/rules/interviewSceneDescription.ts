import { deriveSceneGrounding } from '@storyboard/story-model';
import type { SceneFile } from '@storyboard/story-format';

export function describeSceneKind(scene: SceneFile): string {
  const parts: string[] = [
    scene.card.title ?? scene.stem,
    deriveSceneGrounding(scene, undefined).incident ?? scene.card.purpose,
  ].filter((part): part is string => part !== undefined && part.trim().length > 0);

  return parts.join(' — ');
}
