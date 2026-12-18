import {
  parseSceneCard,
  parseSceneFileName,
  renderSceneCardBody,
  SceneParseError,
  toSceneFrontmatter,
  type SceneCard,
  type SceneFile,
  type SceneFileNameParts,
} from '@storyboard/story-format';

export function parseScene(rawScene: string, fileName: string, summaryText?: string): SceneFile {
  const fileNameParts: SceneFileNameParts | undefined = parseSceneFileName(fileName);
  if (!fileNameParts) {
    throw new SceneParseError(
      'invalid-scene-file-name',
      'Scene 파일명은 `NN-slug.card` 형식이어야 합니다.',
    );
  }

  const card: SceneCard = parseSceneCard(rawScene);
  const resolvedSummary: string | undefined = summaryText ?? card.summary;

  return {
    ...fileNameParts,
    card,
    frontmatter: toSceneFrontmatter(card),
    body: renderSceneCardBody(card, resolvedSummary),
    ...(resolvedSummary === undefined ? {} : { summaryText: resolvedSummary }),
  };
}
