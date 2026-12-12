import { describe, expect, it, vi } from "vitest"
import * as vscode from "vscode"

import { CheckDraftCoverageUseCase } from '../../../../../../packages/story-app/src/drafts/checkDraftCoverageUseCase';

function createUseCase(beats: readonly unknown[] | undefined): {
  checkSceneCoverage: ReturnType<typeof vi.fn>
  readByUri: ReturnType<typeof vi.fn>
  useCase: CheckDraftCoverageUseCase
} {
  const checkSceneCoverage = vi.fn(async () => [{ index: 2, status: "missing", note: "없음" }])
  const readByUri = vi.fn(async () => ({ stem: "01-arrival", card: { beats } }))
  const gateway = {
    createService: vi.fn(() => ({ checkSceneCoverage })),
    getTaskProvider: vi.fn(() => "mock")
  }

  return {
    checkSceneCoverage,
    readByUri,
    useCase: new CheckDraftCoverageUseCase({
      logger: { error: vi.fn() } as never,
      scenes: { readByUri } as never,
      aiGateway: gateway as never
    })
  }
}

describe("CheckDraftCoverageUseCase", () => {
  it("checks the draft text against the beats of the scene card", async () => {
    const { checkSceneCoverage, readByUri, useCase } = createUseCase([
      "도착한다",
      { text: "문을 연다", cast: ["seoha"] }
    ])

    const result = await useCase.execute({
      workspaceRoot: vscode.Uri.file("/workspace"),
      sceneStem: "01-arrival",
      text: "본문"
    })

    expect(readByUri.mock.calls[0]?.[0].path).toBe("/workspace/scene/01-arrival.card")
    expect(checkSceneCoverage).toHaveBeenCalledWith(["도착한다", "문을 연다"], "본문", {
      providerId: "mock",
      attribution: { primary: { kind: "scene", id: "01-arrival" } }
    })
    expect(result).toEqual({
      ok: true,
      beats: ["도착한다", "문을 연다"],
      issues: [{ index: 2, status: "missing", note: "없음" }]
    })
  })

  it("fails without calling the model when the scene card has no beats", async () => {
    const { checkSceneCoverage, useCase } = createUseCase(undefined)

    const result = await useCase.execute({
      workspaceRoot: vscode.Uri.file("/workspace"),
      sceneStem: "01-arrival",
      text: "본문"
    })

    expect(result).toEqual({
      ok: false,
      kind: "failed",
      message: "01-arrival: 씬 카드에 비트가 없어 확인할 것이 없습니다."
    })
    expect(checkSceneCoverage).not.toHaveBeenCalled()
  })
})
