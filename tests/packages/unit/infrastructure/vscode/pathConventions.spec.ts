import { describe, expect, it } from "vitest"

import { isDirectSceneCardFile } from "@storyboard/story-model"
import { Uri, type WorkspaceFolder } from "../../../stubs/vscode"

function workspaceFolderAt(rootPath: string): WorkspaceFolder {
  return { uri: Uri.file(rootPath) as never, name: "project", index: 0 }
}

const workspaceFolder = workspaceFolderAt("/workspace/story")

interface PathContractCase {
  readonly label: string
  readonly filePath: string
  readonly expected: boolean
}

describe("isDirectSceneCardFile contract", () => {
  const cases: PathContractCase[] = [
    { label: "direct .card in scene dir", filePath: "/workspace/story/scene/01.card", expected: true },
    { label: "legacy extension .txt", filePath: "/workspace/story/scene/01.txt", expected: false },
    { label: "wrong extension .md", filePath: "/workspace/story/scene/01.md", expected: false },
    { label: "nested under a subdirectory", filePath: "/workspace/story/scene/sub/01.card", expected: false },
    { label: "outside the scene dir", filePath: "/workspace/story/notes/01.card", expected: false },
    { label: "sibling sharing the scene prefix", filePath: "/workspace/story/scenexyz/01.card", expected: false },
    { label: "case-mismatched dir and file (codec is lowercase-only)", filePath: "/workspace/story/SCENE/01.CARD", expected: false }
  ]

  it.each(cases)("$label → $expected", ({ filePath, expected }) => {
    expect(isDirectSceneCardFile(Uri.file(filePath) as never, workspaceFolder)).toBe(expected)
  })

  it("normalizes backslash paths to forward slashes", () => {
    const windowsWorkspace = workspaceFolderAt("C:\\workspace\\story")
    const sceneFile = Uri.file("C:\\workspace\\story\\scene\\01.card")

    expect(isDirectSceneCardFile(sceneFile as never, windowsWorkspace)).toBe(true)
  })
})
