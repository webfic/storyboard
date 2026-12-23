import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ScenesSidebar } from "@webview/components/sidebar/ScenesSidebar"
import type { SidebarScenesInitialData } from "@webview/lib/types"

describe("ScenesSidebar labels (#343)", () => {
  const oneScene: SidebarScenesInitialData = {
    title: "Scenes",
    scenes: [
      {
        stem: "001-first-night",
        order: 1,
        slug: "first-night",
        title: "첫 밤",
        sceneUri: "file:///work/scene/001-first-night.card/card.yaml",
        status: "missing",
        sceneMtime: 1
      }
    ],
    isStoryboardProject: true,
    usage: {
      scenes: {},
      characters: {},
      backgrounds: {},
      total: { costUsd: 0, tokens: 0, hasUnpricedUsage: false }
    }
  }

  beforeEach(() => {
    vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: vi.fn() }))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("names the scene by its stem, not as a .txt file", () => {
    render(<ScenesSidebar initialData={oneScene} />)

    expect(screen.getByText("001-first-night")).toBeTruthy()
    expect(document.body.textContent).not.toContain(".txt")
  })

  it("labels the draft buttons in Korean, before and while a draft is generated", () => {
    render(<ScenesSidebar initialData={oneScene} />)

    expect(screen.getByRole("button", { name: "초안 열기" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "초안 생성" }))

    expect(screen.getByRole("button", { name: "생성 중…" })).toBeTruthy()
  })
})
