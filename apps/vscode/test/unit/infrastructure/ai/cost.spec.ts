import { describe, expect, it } from "vitest"

import { computeCostUsd } from '@storyboard/story-ai';
import { aiGenerateResponseWithUsage } from '../../../../../../packages/story-ai/src/rules/cost';

describe("computeCostUsd", () => {
  it("returns undefined when model is missing from the catalog", () => {
    expect(
      computeCostUsd({
        providerId: "openai",
        model: "unknown-model",
        usage: { inputTokens: 1_000_000, outputTokens: 1_000_000 }
      })
    ).toBeUndefined()
  })

  it("returns undefined when usage is undefined", () => {
    expect(
      computeCostUsd({
        providerId: "openai",
        model: "gpt-5.4-mini",
        usage: undefined
      })
    ).toBeUndefined()
  })

  it("computes OpenAI tier costs from per-million prices", () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 500_000 }
    expect(
      computeCostUsd({
        providerId: "openai",
        model: "gpt-5.4-mini",
        usage
      })
    ).toBeCloseTo(0.75 * 1 + 4.5 * 0.5, 10)
  })

  it("computes Claude tier costs", () => {
    const usage = { inputTokens: 200_000, outputTokens: 100_000 }
    expect(
      computeCostUsd({
        providerId: "claude",
        model: "claude-haiku-4-5",
        usage
      })
    ).toBeCloseTo(0.2 * 1.0 + 0.1 * 5.0, 10)
  })

  it("computes Google Gemini Flash costs", () => {
    const usage = { inputTokens: 4_000_000, outputTokens: 2_000_000 }
    expect(
      computeCostUsd({
        providerId: "google",
        model: "gemini-3.5-flash-lite",
        usage
      })
    ).toBeCloseTo(4 * 0.3 + 2 * 2.5, 10)
  })

  it.each([
    ["claude", "claude-opus-5-6", 4, 20],
    ["claude", "claude-sonnet-5-6", 2, 10],
    ["openai", "gpt-6.3-astra", 8, 40],
    ["openai", "gpt-6.2-astra", 8, 40],
    ["openai", "gpt-6.2-sol", 2, 10],
    ["google", "gemini-helium", 1.5, 7.5],
    ["google", "gemini-4-neon", 3, 15]
  ] as const)("bills %s %s at $%d in and $%d out (#380)", (providerId, model, inputPrice, outputPrice) => {
    expect(
      computeCostUsd({ providerId, model, usage: { inputTokens: 1_000_000, outputTokens: 1_000_000 } })
    ).toBeCloseTo(inputPrice + outputPrice, 10)
  })

  it.each([
    ["claude-opus-5-6", 5, 0.2],
    ["claude-sonnet-5-6", 2.5, 0.1]
  ] as const)("bills %s cache writes at $%d and reads at $%d (#380)", (model, writePrice, readPrice) => {
    const cacheUsage = { inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 1_000_000, cacheReadInputTokens: 1_000_000 }

    expect(computeCostUsd({ providerId: "claude", model, usage: cacheUsage })).toBeCloseTo(writePrice + readPrice, 12)
  })

  it("treats local Ollama usage as zero dollars", () => {
    expect(
      computeCostUsd({
        providerId: "ollama",
        model: "gemma4:12b",
        usage: { inputTokens: 9_000_000, outputTokens: 9_000_000 }
      })
    ).toBe(0)
  })

  it("bills Claude cache writes and reads on top of the billed input tokens", () => {
    expect(
      computeCostUsd({
        providerId: "claude",
        model: "claude-sonnet-4-6",
        usage: {
          inputTokens: 100,
          outputTokens: 0,
          cacheReadInputTokens: 1_000_000,
          cacheCreationInputTokens: 1_000_000
        }
      })
    ).toBeCloseTo((100 / 1_000_000) * 3.0 + 3.0 * 1.25 + 3.0 * 0.1, 12)
  })

  it("bills Claude Opus 5.5 cache reads at its own multiplier", () => {
    expect(
      computeCostUsd({
        providerId: "claude",
        model: "claude-opus-5-5",
        usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 1_000_000 }
      })
    ).toBeCloseTo(0.2, 12)
  })
})

describe("aiGenerateResponseWithUsage", () => {
  it("keeps the provider's stop reason and leaves an absent one out", () => {
    const stopped = aiGenerateResponseWithUsage({ providerId: "openai", model: "gpt-5.4-mini", text: "hi", stopReason: "length" })
    const unknown = aiGenerateResponseWithUsage({ providerId: "openai", model: "gpt-5.4-mini", text: "hi", stopReason: null })

    expect(stopped.stopReason).toBe("length")
    expect("stopReason" in unknown).toBe(false)
  })

  it("omits usage and cost when usage is absent", () => {
    expect(
      aiGenerateResponseWithUsage({
        providerId: "openai",
        model: "gpt-5.4-mini",
        text: "hi",
        usage: undefined
      })
    ).toEqual({
      providerId: "openai",
      model: "gpt-5.4-mini",
      text: "hi"
    })
  })

  it("includes usage and costUsd when usage is present", () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 0 }
    expect(
      aiGenerateResponseWithUsage({
        providerId: "openai",
        model: "gpt-5.6-luna",
        text: "out",
        usage
      })
    ).toEqual({
      providerId: "openai",
      model: "gpt-5.6-luna",
      text: "out",
      usage,
      costUsd: 0.2
    })
  })
})
