import { describe, expect, it, vi } from "vitest"
import * as vscode from "vscode"

import { InlineCompleter } from "../../../../../../packages/story-drafts/src/useCases/inlineCompleter"

describe("InlineCompleter", () => {
  it("asks the inline completion provider for the scene and returns its text", async () => {
    const completeInline = vi.fn(async () => "이어지는 문장")
    const gateway = {
      createService: vi.fn(() => ({ completeInline })),
      getTaskProvider: vi.fn(() => "mock")
    }
    const workspaceRoot = vscode.Uri.file("/workspace")
    const context = { sceneIntent: "도착" }

    const text = await new InlineCompleter({ aiGateway: gateway as never }).complete({
      workspaceRoot,
      sceneStem: "01-arrival",
      prefix: "문을 열자",
      context
    })

    expect(text).toBe("이어지는 문장")
    expect(gateway.createService).toHaveBeenCalledWith(workspaceRoot)
    expect(gateway.getTaskProvider).toHaveBeenCalledWith("inlineCompletion")
    expect(completeInline).toHaveBeenCalledWith("문을 열자", context, {
      providerId: "mock",
      attribution: { primary: { kind: "scene", id: "01-arrival" } }
    })
  })
})
