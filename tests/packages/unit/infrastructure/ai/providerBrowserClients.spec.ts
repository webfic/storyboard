// @vitest-environment jsdom
import { describe, expect, it } from "vitest"

import { ClaudeProvider } from "../../../../../packages/story-ai/src/providers/ClaudeProvider"
import { GrokProvider } from "../../../../../packages/story-ai/src/providers/GrokProvider"
import { OpenAiProvider } from "../../../../../packages/story-ai/src/providers/OpenAiProvider"

const keyAndModel = { apiKey: "sk-test", model: "test-model" }

describe("provider SDK clients in a browser", () => {
  it("are refused by the SDK unless the host says it calls providers from a browser", () => {
    expect(() => new OpenAiProvider(keyAndModel)).toThrow(/browser/i)
    expect(() => new ClaudeProvider(keyAndModel)).toThrow(/browser/i)
    expect(() => new GrokProvider(keyAndModel)).toThrow(/browser/i)
  })

  it("are built when the host calls providers from a browser", () => {
    expect(() => new OpenAiProvider({ ...keyAndModel, runsInBrowser: true })).not.toThrow()
    expect(() => new ClaudeProvider({ ...keyAndModel, runsInBrowser: true })).not.toThrow()
    expect(() => new GrokProvider({ ...keyAndModel, runsInBrowser: true })).not.toThrow()
  })
})
