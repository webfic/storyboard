import * as vscode from "vscode"
import { describe, expect, it, vi } from "vitest"

import { StudioQuestionRpc } from "@/presentation/messaging/studioQuestionRpcHandlers"

const workspaceRoot = vscode.Uri.file("/ws")
const question = { kind: "scene", id: "start", title: "씬이 시작하는 때", text: "이 씬은 언제 시작하나요?", notes: [], choices: [] }

function rpcWith(questions: Record<string, unknown>, isOpen: boolean = true): StudioQuestionRpc {
  return new StudioQuestionRpc({ questions: questions as never, getProjectRoot: async () => (isOpen ? workspaceRoot : undefined) })
}

describe("studio question rpc", () => {
  it("lists a scene's questions from the desk", async () => {
    const list = vi.fn(async () => ({ ok: true, set: { questions: [question], notes: ["메모"] } }))

    const result = await rpcWith({ list }).handlers()["questions.list"]({ scope: { kind: "scene", stem: "001-harbor" } })

    expect(list).toHaveBeenCalledWith(workspaceRoot, { kind: "scene", stem: "001-harbor" })
    expect(result).toEqual({ ok: true, questions: [question], notes: ["메모"] })
  })

  it("passes an answer on and returns what was written with the questions left", async () => {
    const answer = vi.fn(async () => ({ ok: true, lines: ["씬 카드에 적었습니다: 아침"], set: { questions: [], notes: [] } }))
    const request = { scope: { kind: "scene", stem: "001-harbor" }, kind: "scene", id: "start", answer: { kind: "choice", number: 2 } } as const

    const result = await rpcWith({ answer }).handlers()["questions.answer"](request)

    expect(answer).toHaveBeenCalledWith(workspaceRoot, request)
    expect(result).toEqual({ ok: true, lines: ["씬 카드에 적었습니다: 아침"], questions: [], notes: [] })
  })

  it("says why when the desk refuses or no work is open", async () => {
    const answer = vi.fn(async () => ({ ok: false, message: "이 씬에 남은 질문이 아닙니다." }))
    const request = { scope: { kind: "project" }, kind: "chronology", id: "day-one", answer: { kind: "choice", number: 1 } } as const

    expect(await rpcWith({ answer }).handlers()["questions.answer"](request)).toEqual({
      ok: false,
      message: "이 씬에 남은 질문이 아닙니다.",
      lines: [],
      questions: [],
      notes: []
    })
    expect(await rpcWith({}, false).handlers()["questions.list"]({ scope: { kind: "project" } })).toMatchObject({
      ok: false,
      questions: []
    })
  })
})
