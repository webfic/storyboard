import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { StoryboardScreens } from "../../../../packages/story-ui/src/components/StoryboardScreens"
import { AnsweringTransport } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
})

const scenes = [
  { stem: "001-return", order: 1, slug: "return", title: "귀항", sceneUri: "file:///w/scene/001-return.card", status: "ready", sceneMtime: 1 },
  { stem: "002-key", order: 2, slug: "key", title: "등대의 열쇠", sceneUri: "file:///w/scene/002-key.card", status: "missing", sceneMtime: 2 },
]

function phoneTransport(): AnsweringTransport {
  return new AnsweringTransport({
    "settings.read": () => ({ isDefaultProviderConfigured: true, providers: [] }),
    "scenes.list": () => ({ scenes }),
    "scenes.chapters": () => ({ chapters: [] }),
    "cards.list": () => ({ cards: [] }),
    "usage.read": () => ({}),
    "drafts.read": () => ({ exists: false, body: "", warnings: [] }),
    "drafts.check": () => ({ findings: [] }),
    "novel.status": () => ({ stages: [{ name: "outline", label: "아웃라인" }], budgetUsd: 20, isRunning: false }),
  })
}

describe("StoryboardScreens on a phone", () => {
  it("keeps the desk's four places as bottom tabs", async () => {
    render(<StoryboardScreens transport={phoneTransport()} work={{ title: "달빛 서점" }} />)

    const bottomTabs: HTMLElement = await screen.findByRole("navigation", { name: "아래 탭" })

    expect(within(bottomTabs).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "원고",
      "설정집",
      "실행",
      "스튜디오",
    ])
  })

  it("runs the novel from its own tab and opens a scene it shows on the desk", async () => {
    render(<StoryboardScreens transport={phoneTransport()} work={{ title: "달빛 서점" }} />)

    fireEvent.click(within(await screen.findByRole("navigation", { name: "아래 탭" })).getByText("실행"))

    expect(await screen.findByRole("heading", { name: "장편 실행" })).toBeTruthy()
    expect(screen.queryByLabelText("서랍 닫기")).toBeNull()
    fireEvent.click(await screen.findByLabelText("002 등대의 열쇠 · 초안 없음"))
    expect(await screen.findByRole("heading", { name: "등대의 열쇠" })).toBeTruthy()
    expect(screen.queryByRole("heading", { name: "장편 실행" })).toBeNull()
  })
})
