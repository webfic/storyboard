import { beforeEach, describe, expect, it, vi } from "vitest"

import { AiProviderRegistry, createAiProviderRegistry, StoryboardAiService } from '@storyboard/story-ai';
import { DraftParagraphRevisionPrompt } from '../../../../../../packages/story-ai/src/prompts/draftParagraphRevision';
import { DraftRevisionPrompt } from '../../../../../../packages/story-ai/src/prompts/draftRevision';
import { GrammarCheckPrompt } from '../../../../../../packages/story-ai/src/prompts/grammarCheck';
import { InlineCompletionPrompt } from '../../../../../../packages/story-ai/src/prompts/inlineCompletion';
import { OutlineSynopsisPrompt } from '../../../../../../packages/story-ai/src/prompts/outlineSynopsis';
import { SceneSectionFillPrompt } from '../../../../../../packages/story-ai/src/prompts/sceneSectionFill';
import { SceneSectionParagraphFixPrompt } from '../../../../../../packages/story-ai/src/prompts/sceneSectionParagraphFix';
import { ConfigBridge, SecretStore } from '@storyboard/story-settings';
import type { AiGenerateRequest, AiGenerateResponse } from '@storyboard/story-contracts';
import { type OpenAiClientLike } from '../../../../../../packages/story-ai/src/providers/OpenAiProvider';
import type {
  StoryboardConfigurationLike,
  StoryboardSecretStorageLike,
} from '@storyboard/story-settings';
const stubResponse: AiGenerateResponse = { text: "[]", providerId: "openai" }

function createRegistry(): AiProviderRegistry {
  const secretStore = new SecretStore(
    new FakeSecretStorage(new Map([["storyboard.apiKey.openai", "sk-test"]]))
  )
  const configBridge = new ConfigBridge({
    getConfiguration: (): StoryboardConfigurationLike =>
      new FakeConfiguration(
        new Map<string, unknown>([
          ["ai.provider.default", "openai"],
          ["providers.openai.model", "gpt-5.4-mini"]
        ])
      )
  })

  return createAiProviderRegistry({
    secretStore,
    configBridge,
    createOpenAiClient: (): OpenAiClientLike => ({
      models: { list: async (): Promise<unknown> => ({}) },
      chat: {
        completions: {
          create: async (): Promise<{
            readonly choices: readonly [{ readonly message: { readonly content: string } }]
          }> => ({ choices: [{ message: { content: "[]" } }] })
        }
      }
    })
  })
}

interface ServiceHarness {
  readonly service: StoryboardAiService
  readonly generateSpy: ReturnType<typeof vi.fn>
}

function createHarness(): ServiceHarness {
  const registry = createRegistry()
  const generateSpy = vi.fn(async (): Promise<AiGenerateResponse> => stubResponse)
  vi.spyOn(registry, "generate").mockImplementation(generateSpy)

  return { service: new StoryboardAiService(registry), generateSpy }
}

function lastRequest(generateSpy: ReturnType<typeof vi.fn>): AiGenerateRequest {
  const call = generateSpy.mock.calls.at(-1)
  expect(call).toBeDefined()
  return call![0] as AiGenerateRequest
}

describe("StoryboardAiService temperature/maxTokens contract", () => {
  let harness: ServiceHarness

  beforeEach(() => {
    harness = createHarness()
  })

  describe("Family A — no defaulting (options pass straight through)", () => {
    const character = {
      type: "character" as const,
      id: "elia",
      name: "엘리아",
      description: ["주인공"],
      tags: [],
      traits: ["용감함"],
      relations: [],
      arc: [],
    }

    it("createCharacterPersona with no options sends undefined temperature/maxTokens for personaGeneration", async () => {
      await harness.service.createCharacterPersona(character)

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("personaGeneration")
      expect(request.temperature).toBeUndefined()
      expect(request.maxTokens).toBeUndefined()
    })

    it("createCharacterPersona forwards an explicit override verbatim", async () => {
      await harness.service.createCharacterPersona(character, { temperature: 0.1, maxTokens: 50 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("personaGeneration")
      expect(request.temperature).toBe(0.1)
      expect(request.maxTokens).toBe(50)
    })

    it("applyGenreFormat with no options sends undefined temperature/maxTokens for sceneDraft", async () => {
      await harness.service.applyGenreFormat("대화 본문", "novel")

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("sceneDraft")
      expect(request.temperature).toBeUndefined()
      expect(request.maxTokens).toBeUndefined()
    })

    it("applyGenreFormat forwards an explicit override verbatim", async () => {
      await harness.service.applyGenreFormat("대화 본문", "novel", { temperature: 0.1, maxTokens: 50 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("sceneDraft")
      expect(request.temperature).toBe(0.1)
      expect(request.maxTokens).toBe(50)
    })
  })

  describe("Family B — defaults to prompt config when caller omits values", () => {
    it("checkGrammar defaults to GrammarCheckPrompt.config for grammarCheck", async () => {
      await harness.service.checkGrammar("이건 정말루 중요해.")

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("grammarCheck")
      expect(request.temperature).toBe(GrammarCheckPrompt.config.temperature)
      expect(request.maxTokens).toBe(GrammarCheckPrompt.config.maxTokens)
    })

    it("checkGrammar respects a caller override over the config", async () => {
      await harness.service.checkGrammar("이건 정말루 중요해.", { temperature: 0.9, maxTokens: 11 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("grammarCheck")
      expect(request.temperature).toBe(0.9)
      expect(request.maxTokens).toBe(11)
    })

    it("generateOutlineSynopsis defaults to OutlineSynopsisPrompt.config for outlineSynopsis", async () => {
      await harness.service.generateOutlineSynopsis(outlineBrief)

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("outlineSynopsis")
      expect(request.temperature).toBe(OutlineSynopsisPrompt.config.temperature)
      expect(request.maxTokens).toBe(OutlineSynopsisPrompt.config.maxTokens)
    })

    it("generateOutlineSynopsis respects a caller override over the config", async () => {
      await harness.service.generateOutlineSynopsis(outlineBrief, { temperature: 0.2, maxTokens: 33 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("outlineSynopsis")
      expect(request.temperature).toBe(0.2)
      expect(request.maxTokens).toBe(33)
    })

    it("reviseDraft defaults to DraftRevisionPrompt.config for draftRevision", async () => {
      await harness.service.reviseDraft(draftRevisionInput)

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("draftRevision")
      expect(request.temperature).toBe(DraftRevisionPrompt.config.temperature)
      expect(request.maxTokens).toBe(DraftRevisionPrompt.config.maxTokens)
    })

    it("reviseDraft respects a caller override over the config", async () => {
      await harness.service.reviseDraft(draftRevisionInput, { temperature: 0.4, maxTokens: 77 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("draftRevision")
      expect(request.temperature).toBe(0.4)
      expect(request.maxTokens).toBe(77)
    })

    it("reviseDraftParagraphs runs under the draftRevision task with its own prompt's config", async () => {
      const { body, ...context } = draftRevisionInput
      await harness.service.reviseDraftParagraphs({ ...context, numberedParagraphs: `[1] ${body}`, paragraphCount: 1 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("draftRevision")
      expect(request.temperature).toBe(DraftParagraphRevisionPrompt.config.temperature)
      expect(request.maxTokens).toBe(DraftParagraphRevisionPrompt.config.maxTokens)
    })

    it("fixSceneSectionParagraphs runs under the sceneSectionExpansion task with its own prompt's config", async () => {
      await harness.service.fixSceneSectionParagraphs({
        section: "엘리아가 문을 연다.",
        numberedParagraphs: "[1] 엘리아가 문을 열었다.",
        paragraphCount: 1,
        reasons: ["한글 자모가 홀로 떨어져 글자가 깨졌습니다"]
      })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("sceneSectionExpansion")
      expect(request.temperature).toBe(SceneSectionParagraphFixPrompt.config.temperature)
      expect(request.maxTokens).toBe(SceneSectionParagraphFixPrompt.config.maxTokens)
    })

    it("fillSceneSection runs under the sceneSectionExpansion task with its own prompt's config", async () => {
      await harness.service.fillSceneSection({
        section: "엘리아가 문을 연다.",
        numberedParagraphs: "[1] 엘리아가 문을 열었다.",
        paragraphCount: 1,
        missingLength: 300,
        reasons: ["목표 800자에 크게 못 미칩니다 (500자)"]
      })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("sceneSectionExpansion")
      expect(request.temperature).toBe(SceneSectionFillPrompt.config.temperature)
      expect(request.maxTokens).toBe(SceneSectionFillPrompt.config.maxTokens)
      expect(request.reasoningEffort).toBe("low")
    })

    it("completeInline defaults to InlineCompletionPrompt.config for inlineCompletion", async () => {
      await harness.service.completeInline("그는 창밖을 보며", {})

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("inlineCompletion")
      expect(request.temperature).toBe(InlineCompletionPrompt.config.temperature)
      expect(request.maxTokens).toBe(InlineCompletionPrompt.config.maxTokens)
    })

    it("completeInline respects a caller override over the config", async () => {
      await harness.service.completeInline("그는 창밖을 보며", {}, { temperature: 0.8, maxTokens: 9 })

      const request = lastRequest(harness.generateSpy)
      expect(request.taskName).toBe("inlineCompletion")
      expect(request.temperature).toBe(0.8)
      expect(request.maxTokens).toBe(9)
    })
  })
})

const outlineBrief = {
  projectName: "테스트 소설",
  format: "novel" as const,
  language: "ko",
  tags: [],
  prohibitions: [],
  styleConstraints: [],
  qualityCriteria: []
}

const draftRevisionInput = {
  body: "원본 본문",
  format: "novel" as const,
  instructions: ["보이스를 일관되게"],
  intent: "씬 의도",
  facts: []
}

class FakeSecretStorage implements StoryboardSecretStorageLike {
  public constructor(private readonly values: Map<string, string>) {}

  public async get(key: string): Promise<string | undefined> {
    return this.values.get(key)
  }

  public async store(key: string, value: string): Promise<void> {
    this.values.set(key, value)
  }

  public async delete(key: string): Promise<void> {
    this.values.delete(key)
  }
}

class FakeConfiguration implements StoryboardConfigurationLike {
  public constructor(private readonly values: ReadonlyMap<string, unknown>) {}

  public get<T>(section: string, defaultValue: T): T {
    return (this.values.has(section) ? this.values.get(section) : defaultValue) as T
  }
}
