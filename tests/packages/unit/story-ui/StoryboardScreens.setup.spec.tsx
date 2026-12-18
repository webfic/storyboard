import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { StoryboardScreens } from "../../../../packages/story-ui/src/components/StoryboardScreens"
import { AnsweringTransport, type RpcAnswer } from "../../stubs/screenTransport"

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

const providers = [
  { providerId: "claude", displayName: "Anthropic Claude", hasApiKey: false, isAvailable: true },
  { providerId: "openai", displayName: "OpenAI", hasApiKey: false, isAvailable: true },
  { providerId: "mock", displayName: "Mock", hasApiKey: false, isAvailable: true },
]

function screensTransport(isConfigured: boolean, overrides: Record<string, RpcAnswer> = {}): AnsweringTransport {
  return new AnsweringTransport({
    "settings.read": () => ({ isDefaultProviderConfigured: isConfigured, providers }),
    "scenes.list": () => ({ scenes: [] }),
    "scenes.chapters": () => ({ chapters: [] }),
    "cards.list": () => ({ cards: [] }),
    "usage.read": () => ({}),
    ...overrides,
  })
}

describe("StoryboardScreens setup", () => {
  it("asks for one key on first run and saves it as the default provider", async () => {
    const transport = screensTransport(false)
    render(<StoryboardScreens transport={transport} work={{ title: "달빛 서점" }} />)

    expect(await screen.findByText("AI 키 하나만 넣으면 시작할 수 있습니다")).toBeTruthy()
    expect(screen.queryByText("Mock")).toBeNull()
    fireEvent.click(screen.getByText("저장하고 시작"))
    expect((await screen.findByRole("alert")).textContent).toBe("프로바이더를 고르고 API 키를 넣어 주세요.")
    expect(transport.countOf("secrets.writeApiKey")).toBe(0)
    fireEvent.click(screen.getByLabelText("OpenAI"))
    fireEvent.change(screen.getByLabelText("API 키"), { target: { value: " sk-test " } })
    fireEvent.click(screen.getByText("저장하고 시작"))

    await waitFor(() => expect(transport.countOf("settings.updateDefaultProvider")).toBe(1))
    expect(transport.requests.find((request) => request.method === "secrets.writeApiKey")?.payload).toEqual({
      providerId: "openai",
      apiKey: "sk-test",
    })
    expect(await screen.findByRole("navigation", { name: "화면" })).toBeTruthy()
  })

  it("lets the writer skip the key for now, also when the window draws again", async () => {
    render(<StoryboardScreens transport={screensTransport(false)} work={{ title: "달빛 서점" }} />)

    fireEvent.click(await screen.findByText("나중에 하기"))

    expect(await screen.findByRole("navigation", { name: "화면" })).toBeTruthy()
    cleanup()
    render(<StoryboardScreens transport={screensTransport(false)} work={{ title: "달빛 서점" }} />)
    expect(await screen.findByRole("navigation", { name: "화면" })).toBeTruthy()
    expect(screen.queryByText("AI 키 하나만 넣으면 시작할 수 있습니다")).toBeNull()
  })

  it("opens the new-work wizard for a folder that is not a work yet", async () => {
    render(<StoryboardScreens transport={screensTransport(true)} work={{ title: "moonlight", needsSetup: true }} />)

    expect(await screen.findByText("이 폴더에 새 작품을 만듭니다")).toBeTruthy()
  })

  it("goes straight to the writer's desk when a key is set and the work exists", async () => {
    render(<StoryboardScreens transport={screensTransport(true)} work={{ title: "달빛 서점" }} />)

    expect(await screen.findByRole("navigation", { name: "화면" })).toBeTruthy()
    expect(screen.queryByText("AI 키 하나만 넣으면 시작할 수 있습니다")).toBeNull()
  })
})
