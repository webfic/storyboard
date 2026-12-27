import { describe, expect, it } from "vitest"

import {
  acceptsTemperature,
  aiProviderIds,
  findModelProfile,
  isHiddenProvider,
  listAvailableProviderIds,
  providerCatalog,
  storyboardModelCatalog,
  storyboardModelPricing,
  type AiProviderId,
} from '@storyboard/story-contracts';
import { ConfigBridge } from '@storyboard/story-settings';
import type { StoryboardConfigurationLike } from '@storyboard/story-settings';
describe("storyboardModelCatalog vs package.json defaults", () => {
  it("offers the current Claude models", () => {
    const claudeModelIds = storyboardModelCatalog.claude.map((option) => option.id)

    expect(claudeModelIds).toEqual(
      expect.arrayContaining(["claude-sonnet-5", "claude-opus-5-5", "claude-sonnet-4-6", "claude-haiku-4-5"])
    )
  })

  it.each([
    ["claude", ["claude-opus-5-6", "claude-sonnet-5-6"]],
    ["claude-code", ["claude-opus-5-6", "claude-sonnet-5-6"]],
    ["openai", ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol"]],
    ["chatgpt", ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol"]],
    ["google", ["gemini-helium", "gemini-4-neon"]],
  ] as const)("offers the 2026-12 models on %s without a temperature (#380)", (providerId, modelIds) => {
    expect(storyboardModelCatalog[providerId].map((option) => option.id)).toEqual(
      expect.arrayContaining([...modelIds])
    )
    for (const modelId of modelIds) {
      expect(acceptsTemperature(providerId, modelId), modelId).toBe(false)
    }
  })

  it("no longer offers the Gemini models Google shut down (#380)", () => {
    const googleModelIds = storyboardModelCatalog.google.map((option) => option.id)

    for (const shutDownId of ["gemini-4-argon", "gemini-2.5-pro", "gemini-2.5-flash"]) {
      expect(googleModelIds).not.toContain(shutDownId)
    }
  })

  it("includes every provider model default the ConfigBridge falls back to", () => {
    const configBridge = new ConfigBridge({
      getConfiguration: (): StoryboardConfigurationLike => ({
        get: <T>(_section: string, defaultValue: T): T => defaultValue
      })
    })

    for (const providerId of aiProviderIds) {
      if (providerId === "mock") {
        continue
      }

      const defaultModel = configBridge.getProviderConfig(providerId).model
      expect(typeof defaultModel, `missing default for ${providerId}`).toBe("string")
      const ids = storyboardModelCatalog[providerId as AiProviderId].map((o) => o.id)
      expect(ids).toContain(defaultModel)
    }
  })
})

describe("providerCatalog internal consistency", () => {
  it("lists a default model that the provider actually offers", () => {
    for (const providerId of aiProviderIds) {
      const entry = providerCatalog[providerId]
      if (entry.defaultModel === undefined) {
        continue
      }

      const ids = entry.models.map((model) => model.id)
      expect(ids, `${providerId} default is not in its model list`).toContain(entry.defaultModel)
    }
  })

  it("reaches every listed provider over http or the offline mock", () => {
    for (const providerId of listAvailableProviderIds()) {
      const entry = providerCatalog[providerId]

      expect(["http", "mock"], `${providerId} transport`).toContain(entry.transport)
    }
  })

  it("keeps the retired subscription CLIs out of every list a person is shown", () => {
    for (const retiredId of ["claude-code", "codex", "gemini-cli"]) {
      expect(listAvailableProviderIds(), `${retiredId} is still listed`).not.toContain(retiredId)
    }
  })

  it("hides every provider that spends a subscription", () => {
    for (const providerId of aiProviderIds) {
      if (["cli", "oauth"].includes(providerCatalog[providerId].transport)) {
        expect(isHiddenProvider(providerId), `${providerId} is not hidden`).toBe(true)
      }
    }
  })

  it("keeps model ids unique inside a provider and prices paired", () => {
    for (const providerId of aiProviderIds) {
      const entry = providerCatalog[providerId]
      const ids = entry.models.map((model) => model.id)

      expect(entry.models.length, `${providerId} has no model`).toBeGreaterThan(0)
      expect(new Set(ids).size, `${providerId} repeats a model id`).toBe(ids.length)

      if (entry.transport === "cli" || entry.transport === "oauth") {
        expect(storyboardModelPricing[providerId]).toEqual({})
        continue
      }

      for (const model of entry.models) {
        expect(typeof model.inputPricePerMillion, `${providerId}/${model.id} input price`).toBe("number")
        expect(typeof model.outputPricePerMillion, `${providerId}/${model.id} output price`).toBe("number")
      }
    }
  })
})

describe("model profiles", () => {
  it.each(["claude", "claude-code"])("tunes claude-sonnet-5-5 like claude-sonnet-5 on %s", (providerId) => {
    const sonnet5 = findModelProfile(providerId, "claude-sonnet-5")
    const sonnet55 = findModelProfile(providerId, "claude-sonnet-5-5")

    expect(sonnet55?.knobs).toEqual(sonnet5?.knobs)
    expect(sonnet55?.knobs["generation.section.outputLimit"]).toBe(4500)
  })

  it.each(["claude-opus-5-6", "claude-sonnet-5-6"])("has its own measurement for %s on claude", (model) => {
    const profile = findModelProfile("claude", model)

    expect(profile?.measured?.runs).toBe(3)
    expect(profile?.knobs["generation.section.outputLimit"]).toBe(7000)
  })
})
