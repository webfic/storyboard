import { describe, expect, it, vi } from "vitest"
import * as vscode from "vscode"

import { StudioCardAuditor } from "../../../../../../packages/story-studio/src/useCases/studioCardAuditor"

describe("StudioCardAuditor", () => {
  it("asks the studio validation provider to audit the card against its context", async () => {
    const verdict = { state: "warn", warnings: [{ message: "나이가 씬과 다르다" }] }
    const auditStudioEntity = vi.fn(async () => verdict)
    const gateway = {
      createService: vi.fn(() => ({ auditStudioEntity })),
      getTaskProvider: vi.fn(() => "mock")
    }
    const workspaceRoot = vscode.Uri.file("/workspace")

    const audited = await new StudioCardAuditor({ aiGateway: gateway as never }).audit({
      workspaceRoot,
      entityLabel: "seorin",
      cardText: "name: 서린",
      context: "id: seorin"
    })

    expect(audited).toBe(verdict)
    expect(gateway.createService).toHaveBeenCalledWith(workspaceRoot)
    expect(gateway.getTaskProvider).toHaveBeenCalledWith("studioValidation")
    expect(auditStudioEntity).toHaveBeenCalledWith(
      { entityLabel: "seorin", cardText: "name: 서린", context: "id: seorin" },
      { providerId: "mock" }
    )
  })
})
