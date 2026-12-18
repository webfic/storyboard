import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ScenesSidebar } from "../../../../packages/story-ui/src/components/sidebar/ScenesSidebar"
import type { SceneListItem, SidebarScenesInitialData } from "../../../../packages/story-ui/src/lib/types"
import { renderOnTransport } from "../../stubs/screenTransport"

const emptyUsage = {
  scenes: {},
  characters: {},
  backgrounds: {},
  total: { costUsd: 0, tokens: 0, hasUnpricedUsage: false }
}

const openingScene: SceneListItem = {
  stem: "001-opening",
  order: 1,
  slug: "opening",
  sceneUri: "file:///ws/scene/001-opening.card",
  status: "missing",
  sceneMtime: 0,
  title: "등대의 열쇠"
}

afterEach(() => {
  cleanup()
})

describe("ScenesSidebar empty states", () => {
  it("asks for a work folder when it is not a Storyboard project", () => {
    const initial: SidebarScenesInitialData = {
      title: "Scenes",
      scenes: [],
      isStoryboardProject: false,
      usage: emptyUsage
    }

    renderOnTransport(<ScenesSidebar initialData={initial} onOpenScene={vi.fn()} />)

    expect(screen.getByText("아직 Storyboard 작품이 아닙니다")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("points to the studio when the work has no scenes", () => {
    const initial: SidebarScenesInitialData = {
      title: "Scenes",
      scenes: [],
      isStoryboardProject: true,
      usage: emptyUsage
    }

    renderOnTransport(<ScenesSidebar initialData={initial} onOpenScene={vi.fn()} />)

    expect(screen.getByText("스튜디오에서 설명 한 줄로 씬을 만들 수 있습니다.")).toBeTruthy()
  })
})

describe("ScenesSidebar actions", () => {
  it("hands a picked scene to the screen around it", () => {
    const onOpenScene = vi.fn()
    const initial: SidebarScenesInitialData = {
      title: "Scenes",
      scenes: [openingScene],
      isStoryboardProject: true,
      usage: emptyUsage
    }

    renderOnTransport(<ScenesSidebar initialData={initial} onOpenScene={onOpenScene} />)
    fireEvent.click(screen.getByText("등대의 열쇠"))

    expect(onOpenScene).toHaveBeenCalledWith(openingScene)
  })

  it("asks the engine for a draft and lists the scenes again when it is done", async () => {
    const initial: SidebarScenesInitialData = {
      title: "Scenes",
      scenes: [openingScene],
      isStoryboardProject: true,
      usage: emptyUsage
    }
    const postMessage = renderOnTransport(<ScenesSidebar initialData={initial} onOpenScene={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Generate" }))
    const generate = postMessage.mock.calls[0]?.[0] as { id: string; method: string; payload: unknown }
    expect(generate).toMatchObject({ method: "scenes.generateDraft", payload: { uri: openingScene.sceneUri } })
    expect(screen.getByRole("button", { name: "Generating…" })).toBeTruthy()

    window.dispatchEvent(new MessageEvent("message", { data: { type: "response", id: generate.id, ok: true, payload: {} } }))
    await waitFor(() => expect(postMessage.mock.calls.length).toBe(2))
    const list = postMessage.mock.calls[1]?.[0] as { id: string; method: string }
    expect(list.method).toBe("scenes.list")

    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "response", id: list.id, ok: true, payload: { scenes: [{ ...openingScene, status: "ready" }] } }
      })
    )
    await waitFor(() => expect(screen.getByRole("button", { name: "Generate" })).toBeTruthy())
  })
})
