import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { StoryboardScreens } from "../../../../packages/story-ui/src/components/StoryboardScreens"
import { AnsweringTransport, type RpcAnswer } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

const scene = { stem: "001-return", order: 1, slug: "return", title: "귀항", sceneUri: "file:///w/scene/001-return.card", status: "ready", sceneMtime: 1 }

function screensTransport(save: RpcAnswer): AnsweringTransport {
  return new AnsweringTransport({
    "settings.read": () => ({ isDefaultProviderConfigured: true, providers: [] }),
    "scenes.list": () => ({ scenes: [scene] }),
    "scenes.chapters": () => ({ chapters: [] }),
    "cards.list": () => ({ cards: [] }),
    "cards.narrators": () => ({ narrators: [] }),
    "cards.relations": () => ({ people: [], relations: [] }),
    "usage.read": () => ({}),
    "drafts.read": () => ({ exists: true, body: "처음 글", warnings: [] }),
    "drafts.check": () => ({ findings: [] }),
    "drafts.save": save,
  })
}

async function editTheManuscript(text: string): Promise<void> {
  const editor = await screen.findByLabelText("원고")
  fireEvent.change(editor, { target: { value: text } })
}

describe("StoryboardScreens with unsaved text", () => {
  it("saves the manuscript at once when the writer opens another tab", async () => {
    const transport = screensTransport(() => ({ status: "saved" }))
    render(<StoryboardScreens transport={transport} work={{ title: "달빛 서점" }} />)
    await editTheManuscript("고친 글")

    fireEvent.click(screen.getByRole("button", { name: "설정집" }))

    await waitFor(() => expect(transport.countOf("drafts.save")).toBe(1), { timeout: 500 })
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("finishes saving when the window is about to close", async () => {
    const transport = screensTransport(() => ({ status: "saved" }))
    const stopAsking = vi.fn()
    const onWindowLeaving = vi.fn((_finishSaving: () => Promise<boolean>) => stopAsking)
    render(<StoryboardScreens transport={transport} work={{ title: "달빛 서점" }} onWindowLeaving={onWindowLeaving} />)
    await editTheManuscript("닫기 직전에 고친 글")

    expect(await onWindowLeaving.mock.calls[0]?.[0]()).toBe(true)

    expect(transport.requests.find((request) => request.method === "drafts.save")?.payload).toEqual({
      sceneStem: "001-return",
      body: "닫기 직전에 고친 글",
    })
    cleanup()
    expect(stopAsking).toHaveBeenCalledTimes(1)
  })

  it("tells the writer on any tab that the text is not saved, and saves it on request", async () => {
    let isDiskFull = true
    const transport = screensTransport(() => {
      if (isDiskFull) {
        throw new Error("디스크가 가득 찼습니다")
      }
      return { status: "saved" }
    })
    render(<StoryboardScreens transport={transport} work={{ title: "달빛 서점" }} />)
    await editTheManuscript("고친 글")

    fireEvent.click(screen.getByRole("button", { name: "설정집" }))

    const notice = await screen.findByRole("alert")
    expect(notice.textContent).toContain("«귀항»에 쓴 글을 저장하지 못했습니다")
    expect(notice.textContent).toContain("디스크가 가득 찼습니다")

    isDiskFull = false
    fireEvent.click(screen.getByText("다시 하기"))

    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
    expect(transport.requests.filter((request) => request.method === "drafts.save").at(-1)?.payload).toEqual({
      sceneStem: "001-return",
      body: "고친 글",
    })
  })
})
