import { describe, expect, it } from "vitest"

import { ConfigBridge, SecretStore } from '@storyboard/story-settings';
import { createAiProviderRegistry, StoryboardAiService } from '@storyboard/story-ai';
import type { AiMessage } from '@storyboard/story-contracts';
import { type OpenAiClientLike } from '../../../../../../packages/story-ai/src/providers/OpenAiProvider';
import type {
  StoryboardConfigurationLike,
  StoryboardSecretStorageLike,
} from '@storyboard/story-settings';
describe("StoryboardAiService", () => {
  const paragraphRevisionInput = {
    numberedParagraphs: "[1] 첫 문단.\n\n[2] 둘째 문단.",
    paragraphCount: 2,
    format: "novel",
    instructions: ["고칠 것"],
    intent: "목적",
    facts: []
  } as const

  it("builds persona and genre-format requests through the registry", async () => {
    const service = createAiService({ completionText: "나는 엘리아다." })

    await expect(
      service.createCharacterPersona({
        type: "character",
        id: "elia",
        name: "엘리아",
        description: ["주인공"],
        tags: [],
        traits: ["용감함"],
        relations: [],
        arc: [],
      })
    ).resolves.toBe("나는 엘리아다.")
  })

  it("returns trimmed background atmosphere through the registry", async () => {
    const service = createAiService({ completionText: "  분필 냄새가 떠도는 오후의 정적.  " })

    await expect(
      service.describeBackground({
        type: "location",
        id: "school-hall",
        name: "복도",
        description: ["낡은 복도"],
        characterIds: [],
        tags: ["학교"]
      })
    ).resolves.toBe("분필 냄새가 떠도는 오후의 정적.")
  })

  it("parses traits bullets per character from model output", async () => {
    const service = createAiService({
      completionText: `- 활발하게 교실 앞으로 걸어 나섬
- 친구를 안심시키며 또렷하게 말함`
    })

    await expect(service.extractTraitsByCharacter("엘리아가 앞으로 나선다.", ["엘리아"])).resolves.toEqual({
      엘리아: ["활발하게 교실 앞으로 걸어 나섬", "친구를 안심시키며 또렷하게 말함"]
    })
  })

  it("parses grammar issues from JSON array output", async () => {
    const service = createAiService({
      completionText:
        '[{"start":2,"end":6,"original":"정말루","suggestion":"정말로","reason":"표준어 표현으로 교정"}]'
    })

    await expect(service.checkGrammar("이건 정말루 중요해.")).resolves.toEqual([
      {
        start: 2,
        end: 6,
        original: "정말루",
        suggestion: "정말로",
        reason: "표준어 표현으로 교정"
      }
    ])
  })

  it("parses card candidate fields per character from JSON object output", async () => {
    const service = createAiService({
      completionText:
        '{"attributes":[{"key":"나이","value":"17"}],"relations":[{"target":"지훈","type":"친구"}],"arc":{"summary":"학교에 도착해 친구를 만남"}}'
    })

    await expect(service.extractCardCandidatesByCharacter("엘리아가 지훈을 만났다.", ["엘리아"])).resolves.toEqual({
      엘리아: {
        attributes: [{ key: "나이", value: "17" }],
        relations: [{ target: "지훈", type: "친구" }],
        description: [],
        voice: [],
        desire: [],
        arc: { summary: "학교에 도착해 친구를 만남" }
      }
    })
  })

  it("Q8: parses continuity issues and defaults missing severity to high", async () => {
    const service = createAiService({
      completionText:
        '[{"start":0,"end":5,"original":"파란 눈","reason":"설정상 엘리아의 눈동자 색은 녹색"}]'
    })

    await expect(
      service.checkContinuity("파란 눈의 엘리아가 걸어왔다.", ["엘리아 — 눈동자 색: 녹색"])
    ).resolves.toEqual([
      {
        start: 0,
        end: 5,
        original: "파란 눈",
        reason: "설정상 엘리아의 눈동자 색은 녹색",
        severity: "high"
      }
    ])
  })

  it("Q9: defaults invalid severity values to high", async () => {
    const service = createAiService({
      completionText:
        '[{"start":0,"end":5,"original":"파란 눈","reason":"색 모순","severity":"critical"},{"start":6,"end":9,"original":"엘리아","reason":"이름 모순","severity":123}]'
    })

    const issues = await service.checkContinuity("파란 눈의 엘리아가 걸어왔다.", ["엘리아 — 눈동자 색: 녹색"])

    expect(issues).toHaveLength(2)
    expect(issues[0]?.severity).toBe("high")
    expect(issues[1]?.severity).toBe("high")
  })

  it("Q10: preserves an explicit low severity", async () => {
    const service = createAiService({
      completionText:
        '[{"start":0,"end":5,"original":"파란 눈","reason":"색 모순","severity":"low"}]'
    })

    await expect(
      service.checkContinuity("파란 눈의 엘리아가 걸어왔다.", ["엘리아 — 눈동자 색: 녹색"])
    ).resolves.toEqual([
      {
        start: 0,
        end: 5,
        original: "파란 눈",
        reason: "색 모순",
        severity: "low"
      }
    ])
  })

  it("marks the findings about a secret of the chronology, and checks with secrets alone (#339)", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({
      completionText:
        '[{"start":0,"end":2,"original":"편지","reason":"아직 밝히지 않은 일","severity":"high","secret":1},' +
        '{"start":3,"end":5,"original":"알았다","reason":"준이 남의 편지를 숨긴 일을 이미 안다","severity":"high"},' +
        '{"start":6,"end":8,"original":"파란 눈","reason":"색 모순","severity":"low"}]',
      capture
    })

    const issues = await service.checkContinuity("편지를 알았다 파란 눈", [], {
      secrets: ["7년 전, 준: 준이 남의 편지를 숨긴다 · 아는 인물: 준"]
    })

    expect(issues.map((issue) => issue.secret)).toEqual([true, true, undefined])
    expect(capture.lastMessages?.[1]?.content).toContain("[밝히지 않은 일]\n1. 7년 전, 준: 준이 남의 편지를 숨긴다")
  })

  it("drops the continuity findings the check itself says need no fix (#312)", async () => {
    const service = createAiService({
      completionText:
        '[{"start":0,"end":5,"original":"파란 눈","reason":"색 모순","severity":"low","needsFix":true},{"start":6,"end":9,"original":"엘리아","reason":"설정과 맞아 모순이 아니다","severity":"low","needsFix":false}]'
    })

    const issues = await service.checkContinuity("파란 눈의 엘리아가 걸어왔다.", ["엘리아 — 눈동자 색: 녹색"])

    expect(issues.map((issue) => issue.original)).toEqual(["파란 눈"])
  })

  it("drops the internal-consistency findings the check itself withdraws (#321)", async () => {
    const service = createAiService({
      completionText:
        '[{"start":0,"end":5,"original":"키가 컸다","reason":"«키가 작다»와 함께 참일 수 없다","severity":"high","needsFix":true},{"start":6,"end":9,"original":"웃었다","reason":"다른 자리와 함께 참일 수 있어 문제 없다","severity":"low","needsFix":false}]'
    })

    const issues = await service.checkConsistency("키가 컸다. 웃었다.", [])

    expect(issues.map((issue) => issue.original)).toEqual(["키가 컸다"])
  })

  it("drops the critique findings the critique itself withdraws (#312)", async () => {
    const service = createAiService({
      completionText:
        '[{"category":"physical","severity":"high","excerpt":"왼손으로 컵을 들었다","comment":"실제로 가능한 동작이라 문제 없음","needsFix":false},{"category":"voice","severity":"low","comment":"말투가 카드와 다르다"}]'
    })

    const issues = await service.critiqueDraft({ body: "본문", intent: "목적", characters: ["엘리아"], facts: [] })

    expect(issues).toEqual([{ category: "voice", severity: "low", comment: "말투가 카드와 다르다" }])
  })

  it("refuses a continuity check cut at the output limit instead of reading it as clean (#193)", async () => {
    const service = createAiService({ completionText: '[{"start":0,', finishReason: "length" })

    await expect(
      service.checkContinuity("파란 눈의 엘리아가 걸어왔다.", ["엘리아 — 눈동자 색: 녹색"])
    ).rejects.toMatchObject({ code: "generation-failed", providerId: "openai" })
  })

  it("refuses a critique cut at the output limit instead of reading it as passed (#193)", async () => {
    const service = createAiService({ completionText: '[{"kind":"voice",', finishReason: "length" })

    await expect(
      service.critiqueDraft({ body: "본문", intent: "목적", characters: ["엘리아"], facts: [] })
    ).rejects.toMatchObject({ code: "generation-failed", providerId: "openai" })
  })

  it("tells the revise loop that a revision was cut at the output limit (#198)", async () => {
    const service = createAiService({ completionText: "고친 본문의 앞부분", finishReason: "length" })

    await expect(
      service.reviseDraft({ body: "본문", format: "novel", instructions: ["고칠 것"], intent: "목적", facts: [] })
    ).resolves.toEqual({ text: "고친 본문의 앞부분", isTruncated: true })
  })

  it("reads the paragraphs a revision rewrote", async () => {
    const service = createAiService({ completionText: '[{"n":2,"text":"고친 문단."}]' })

    await expect(service.reviseDraftParagraphs(paragraphRevisionInput)).resolves.toEqual([
      { paragraph: 2, text: "고친 문단." }
    ])
  })

  it("does not use a list of paragraphs cut at the output limit, even when it can be read", async () => {
    const service = createAiService({ completionText: '[{"n":1,"text":"고친 문단."}]', finishReason: "length" })

    await expect(service.reviseDraftParagraphs(paragraphRevisionInput)).resolves.toBeUndefined()
  })

  it("reads the paragraphs a section fix rewrote, and no list cut at the output limit", async () => {
    const completionText: string = '[{"n":2,"text":"고친 문단."}]'
    const input = {
      section: "엘리아가 문을 연다.",
      numberedParagraphs: "[1] 첫 문단.\n\n[2] 둘째 문단.",
      paragraphCount: 2,
      reasons: ["외국 문자가 섞였습니다"]
    } as const

    await expect(createAiService({ completionText }).fixSceneSectionParagraphs(input)).resolves.toEqual([
      { paragraph: 2, text: "고친 문단." }
    ])
    await expect(
      createAiService({ completionText, finishReason: "length" }).fixSceneSectionParagraphs(input)
    ).resolves.toBeUndefined()
  })

  it("reads the paragraphs that fill a short section, and no list cut at the output limit", async () => {
    const completionText: string = '[{"n":1,"text":"새 문단."}]'
    const input = {
      section: "엘리아가 문을 연다.",
      numberedParagraphs: "[1] 첫 문단.\n\n[2] 둘째 문단.",
      paragraphCount: 2,
      missingLength: 300,
      reasons: ["목표 800자에 크게 못 미칩니다 (500자)"]
    } as const

    await expect(createAiService({ completionText }).fillSceneSection(input)).resolves.toEqual([
      { paragraph: 1, text: "새 문단." }
    ])
    await expect(
      createAiService({ completionText, finishReason: "length" }).fillSceneSection(input)
    ).resolves.toBeUndefined()
  })

  it("skips the model call and returns nothing when no facts are provided", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({ completionText: "[]", capture })

    await expect(service.checkContinuity("아무 본문", [])).resolves.toEqual([])
    expect(capture.lastMessages).toBeUndefined()
  })

  it("returns trimmed text for inline completion and draft expansion", async () => {
    const service = createAiService({
      completionText: "  그는 잠시 웃으며 고개를 끄덕였다.  "
    })

    await expect(
      service.completeInline("그는 창밖을 보며", {
        activeCharacter: "엘리아",
        background: "학교 복도"
      })
    ).resolves.toBe("그는 잠시 웃으며 고개를 끄덕였다.")

    await expect(
      service.expandDraft("그는 문을 열었다.", {
        activeCharacter: "엘리아",
        background: "학교 복도"
      })
    ).resolves.toBe("그는 잠시 웃으며 고개를 끄덕였다.")
  })

  it("returns trimmed text for draft augment", async () => {
    const service = createAiService({
      completionText: "  그는 잠시 웃으며 고개를 끄덕였다.  "
    })

    await expect(
      service.augmentDraft({
        target: "그는 문을 열었다.",
        scope: "selection",
        format: "novel",
        cards: ["[엘리아] 역할: main"],
        facts: ["엘리아 — 눈동자 색: 녹색"]
      })
    ).resolves.toBe("그는 잠시 웃으며 고개를 끄덕였다.")
  })

  it("sends prompt as separated system/user messages", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({ completionText: "[]", capture })

    await service.checkGrammar("이건 정말루 중요해.")

    expect(capture.lastMessages).toBeDefined()
    expect(capture.lastMessages).toHaveLength(2)
    expect(capture.lastMessages?.[0]?.role).toBe("system")
    expect(capture.lastMessages?.[1]?.role).toBe("user")
    expect(capture.lastMessages?.[1]?.content).toContain("이건 정말루 중요해.")
  })

  it("skips the model call and returns nothing when no beats are provided for coverage", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({ completionText: "[]", capture })

    await expect(service.checkSceneCoverage([], "엘리아가 복도를 걸었다.")).resolves.toEqual([])
    expect(capture.lastMessages).toBeUndefined()
  })

  it("calls the registry once and coerces the scene-coverage response", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({
      completionText: '[{"index":2,"status":"missing","note":"잠긴 문 장면이 빠짐"},{"index":5,"status":"missing"}]',
      capture
    })

    const issues = await service.checkSceneCoverage(
      ["엘리아가 복도를 걷는다.", "잠긴 문 앞에 선다.", "문이 열린다."],
      "엘리아는 복도를 걸었고 문이 열렸다."
    )

    expect(issues).toEqual([{ index: 2, status: "missing", note: "잠긴 문 장면이 빠짐" }])
    expect(capture.lastMessages).toBeDefined()
    expect(capture.lastMessages?.[1]?.content).toContain("엘리아는 복도를 걸었고 문이 열렸다.")
  })

  it("uses xs prompt variant when provider is ollama", async () => {
    const capture: MessageCapture = {}
    const service = createAiService({ completionText: "[]", capture, defaultProvider: "ollama" })

    await service.checkGrammar("이건 정말루 중요해.")

    expect(capture.lastProviderId).toBe("ollama")
    expect(capture.lastMessages).toBeDefined()
    expect(capture.lastMessages?.[0]?.role).toBe("system")
    expect(capture.lastMessages?.[0]?.content.length ?? 0).toBeLessThan(140)
  })
})

interface MessageCapture {
  lastMessages?: readonly AiMessage[]
  lastProviderId?: string
}

function createAiService(options: {
  readonly completionText: string
  readonly finishReason?: string
  readonly defaultProvider?: "openai" | "ollama"
  readonly capture?: MessageCapture
}): StoryboardAiService {
  const secretStore = new SecretStore(new FakeSecretStorage(new Map([["storyboard.apiKey.openai", "sk-test"]])))
  const configBridge = new ConfigBridge({
    getConfiguration: (): StoryboardConfigurationLike =>
      new FakeConfiguration(
        new Map<string, unknown>([
          ["ai.provider.default", options.defaultProvider ?? "openai"],
          ["providers.openai.model", "gpt-5.4-mini"],
          ["providers.ollama.baseUrl", "http://localhost:11434"],
          ["providers.ollama.model", "llama3.3"]
        ])
      )
  })

  return new StoryboardAiService(
    createAiProviderRegistry({
      secretStore,
      configBridge,
      createOpenAiClient: (): OpenAiClientLike => ({
        models: {
          list: async (): Promise<unknown> => ({})
        },
        chat: {
          completions: {
            create: async (request: { readonly messages: readonly AiMessage[] }): Promise<{ readonly choices: readonly [{ readonly message: { readonly content: string }; readonly finish_reason?: string }] }> => {
              if (options.capture) {
                options.capture.lastMessages = request.messages
                options.capture.lastProviderId = "openai"
              }
              return {
                choices: [
                  {
                    message: { content: options.completionText },
                    ...(options.finishReason !== undefined ? { finish_reason: options.finishReason } : {})
                  }
                ]
              }
            }
          }
        }
      }),
      createOllamaClient: () => ({
        get: async (): Promise<unknown> => ({}),
        post: async (
          _path: string,
          body: { readonly messages: readonly AiMessage[] }
        ): Promise<{ readonly message: { readonly content: string } }> => {
          if (options.capture) {
            options.capture.lastMessages = body.messages
            options.capture.lastProviderId = "ollama"
          }
          return {
            message: { content: options.completionText }
          }
        }
      })
    })
  )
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
