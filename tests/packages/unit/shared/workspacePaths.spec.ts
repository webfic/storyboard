import { describe, expect, it } from "vitest"

import {
  STORYBOARD_FILE_EXTENSIONS,
  STORYBOARD_RELATIVE_PATHS,
} from "@storyboard/story-format";
import { characterCardRelativePath } from "../../../../packages/story-format/src/format/bundlePaths"
import { draftRelativePath, sceneRelativePath } from "../../../../packages/story-format/src/format/paths"
import { storyboardGitignoreEntries } from "../../../../packages/story-format/src/format/gitignore"

describe("workspace path conventions", () => {
  it("builds card and draft paths under the directories the table names", () => {
    expect(characterCardRelativePath("hana")).toBe(
      `${STORYBOARD_RELATIVE_PATHS.characterDirectory}/hana${STORYBOARD_FILE_EXTENSIONS.card}/card.yaml`
    )
    expect(sceneRelativePath("01-start")).toBe(
      `${STORYBOARD_RELATIVE_PATHS.sceneDirectory}/01-start${STORYBOARD_FILE_EXTENSIONS.card}`
    )
    expect(draftRelativePath("01-start")).toBe(
      `${STORYBOARD_RELATIVE_PATHS.draftDirectory}/01-start${STORYBOARD_FILE_EXTENSIONS.draft}`
    )
  })

  it("ignores the generated directories the table names", () => {
    for (const directory of [
      STORYBOARD_RELATIVE_PATHS.cacheDirectory,
      STORYBOARD_RELATIVE_PATHS.manuscriptDirectory
    ]) {
      expect(storyboardGitignoreEntries, `${directory} is not ignored`).toContain(`${directory}/`)
    }
  })
})
