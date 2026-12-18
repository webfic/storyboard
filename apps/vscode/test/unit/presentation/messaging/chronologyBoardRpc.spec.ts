import * as vscode from "vscode"
import { afterEach, describe, expect, it, vi } from "vitest"

import { cardEditorViewType } from "@/contributionIds"
import { ChronologyBoardRpc } from "@/presentation/messaging/chronologyBoardRpcHandlers"

const workspaceRoot = vscode.Uri.file("/ws")
const board = {
  exists: true,
  days: [],
  people: [],
  unplaced: [],
  findings: [],
  chronologyPath: ".storyboard/chronology.yaml"
}

function rpcWith(make: unknown, isOpen: boolean = true): ChronologyBoardRpc {
  return new ChronologyBoardRpc({
    board: { make } as never,
    getProjectRoot: async () => (isOpen ? workspaceRoot : undefined)
  })
}

describe("chronology board rpc", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("reads the board of the open work", async () => {
    const make = vi.fn(async () => ({ ok: true, board }))

    expect(await rpcWith(make).handlers()["chronology.board"]({})).toEqual({ ok: true, board })
    expect(make).toHaveBeenCalledWith(workspaceRoot)
  })

  it("says why when the chronology cannot be read or no work is open", async () => {
    const make = vi.fn(async () => ({ ok: false, message: "연대기 파일을 읽지 못했습니다" }))

    expect(await rpcWith(make).handlers()["chronology.board"]({})).toEqual({
      ok: false,
      message: "연대기 파일을 읽지 못했습니다"
    })
    expect(await rpcWith(make, false).handlers()["chronology.board"]({})).toMatchObject({ ok: false })
  })

  it("opens a card in the card viewer and any other file as text", async () => {
    const executeCommand = vi.spyOn(vscode.commands, "executeCommand")

    await rpcWith(vi.fn()).handlers()["chronology.open"]({ path: "scene/003-letter.card/card.yaml" })
    await rpcWith(vi.fn()).handlers()["chronology.open"]({ path: ".storyboard/chronology.yaml" })

    expect(executeCommand.mock.calls.map(([command, uri, view]) => [command, (uri as vscode.Uri).fsPath, view])).toEqual([
      ["vscode.openWith", "/ws/scene/003-letter.card/card.yaml", cardEditorViewType],
      ["vscode.open", "/ws/.storyboard/chronology.yaml", undefined]
    ])
  })
})
