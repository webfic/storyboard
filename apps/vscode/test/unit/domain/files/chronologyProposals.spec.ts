import { describe, expect, it } from "vitest"
import {
  chronologyProposalKey,
  describeChronologyProposal,
  orderChronologyProposals,
  reviseChronologyProposal,
  screenChronologyProposals,
  type ChronologyProposal,
} from "@storyboard/story-chronology"
import { emptyChronologyProposalBook, parseChronologyProposalBook, serializeChronologyProposalBook } from "../../../../../../packages/story-chronology/src/rules/chronologyProposals"
import { type StoryChronology } from "@storyboard/story-format"
import { coerceProposedChronology } from "@storyboard/story-contracts"

const sceneA = "a0000000-0000-4000-8000-000000000001"
const sceneB = "a0000000-0000-4000-8000-000000000002"
const hana = "c0000000-0000-4000-8000-000000000001"

const names: Record<string, string> = { [sceneA]: "001-harbor", [sceneB]: "002-market", [hana]: "하나" }
const nameOf = (id: string): string => names[id] ?? id

const dayOne: ChronologyProposal = { kind: "day-one", id: "day-one", dayOne: "하나가 섬에 온 날", source: "작품", why: "첫 씬" }
const placeB: ChronologyProposal = {
  kind: "scene",
  id: "scene-002-market",
  placement: { scene: sceneB, day: 3, from: "agent" },
  source: "씬 002-market",
  why: "«사흘 뒤»"
}
const letter: ChronologyProposal = {
  kind: "event",
  id: "letter",
  event: { id: "letter", when: { before: { years: 7 } }, what: "하나가 편지를 숨긴다.", who: [hana], reveal: sceneB, from: "agent" },
  source: "인물 hana",
  why: "카드의 진술"
}
const errand: ChronologyProposal = {
  kind: "event",
  id: "errand",
  event: { id: "errand", when: { day: 2, part: "evening" }, what: "하나가 우체국에 다녀온다", who: [hana], from: "agent" },
  source: "씬 002-market",
  why: "비트 1"
}

describe("screenChronologyProposals (#339)", () => {
  it("keeps out what the chronology already has, what the author dropped, and a second proposal for the same thing", () => {
    const chronology: StoryChronology = {
      dayOne: "작가가 정한 첫날",
      scenes: [{ scene: sceneA, day: 1, from: "author" }],
      events: [{ id: "old", when: { day: 1 }, what: "하나가  편지를 숨긴다", from: "author" }]
    }
    const placeA: ChronologyProposal = { ...placeB, id: "scene-001-harbor", placement: { scene: sceneA, day: 2, from: "agent" } }
    const placeBAgain: ChronologyProposal = { ...placeB, id: "scene-002-market-2", placement: { scene: sceneB, day: 4, from: "agent" } }

    const screened = screenChronologyProposals(
      [dayOne, placeA, placeB, placeBAgain, letter, errand],
      chronology,
      [chronologyProposalKey(errand)]
    )

    expect(screened.kept.map(({ id }) => id)).toEqual(["scene-002-market"])
    expect(screened.skipped.map(({ proposal, reason }) => [proposal.id, reason])).toEqual([
      ["day-one", "written"],
      ["scene-001-harbor", "written"],
      ["scene-002-market-2", "duplicate"],
      ["letter", "written"],
      ["errand", "dropped"]
    ])
  })

  it("lets a dropped placement come back on another day", () => {
    const otherDay: ChronologyProposal = { ...placeB, placement: { scene: sceneB, day: 4, from: "agent" } }

    expect(screenChronologyProposals([otherDay], { scenes: [], events: [] }, [chronologyProposalKey(placeB)]).kept).toEqual([otherDay])
  })
})

describe("orderChronologyProposals and describeChronologyProposal (#339)", () => {
  it("asks the first day, then scenes in reading order, then events in time order", () => {
    const ordered = orderChronologyProposals([errand, letter, placeB, dayOne], (scene) => (scene === sceneB ? 2 : 1))

    expect(ordered.map(({ id }) => id)).toEqual(["day-one", "scene-002-market", "letter", "errand"])
    expect(ordered.map((proposal) => describeChronologyProposal(proposal, nameOf))).toEqual([
      "1일째: 하나가 섬에 온 날",
      "씬 002-market → 3일째",
      "사건 letter: 7년 전, 하나: 하나가 편지를 숨긴다. · 밝히는 씬: 002-market",
      "사건 errand: 2일째 저녁, 하나: 하나가 우체국에 다녀온다"
    ])
  })
})

describe("reviseChronologyProposal (#339)", () => {
  it("reads a new day for a scene and keeps its flashback mark, and a new text for an event", () => {
    const flashback: ChronologyProposal = { ...placeB, placement: { scene: sceneB, day: 3, aside: "past", from: "agent" } }

    expect(reviseChronologyProposal(flashback, "7년 전")).toMatchObject({
      ok: true,
      proposal: { placement: { scene: sceneB, before: { years: 7 }, aside: "past", from: "agent" } }
    })
    expect(reviseChronologyProposal(letter, "하나가 편지를 태운다")).toMatchObject({ ok: true, proposal: { event: { what: "하나가 편지를 태운다", from: "agent" } } })
    expect(reviseChronologyProposal(placeB, "언젠가").ok).toBe(false)
    expect(reviseChronologyProposal(dayOne, "  ").ok).toBe(false)
  })
})

describe("the proposal book (#339)", () => {
  it("round-trips and reads a broken file as empty", () => {
    const book = { pending: [dayOne, placeB, letter], dropped: ["event:x"] }

    expect(parseChronologyProposalBook(serializeChronologyProposalBook(book))).toEqual(book)
    expect(parseChronologyProposalBook("{")).toEqual(emptyChronologyProposalBook)
    expect(parseChronologyProposalBook('{"pending":[{"kind":"scene"}],"dropped":[]}')).toEqual(emptyChronologyProposalBook)
  })
})

describe("coerceProposedChronology (#339)", () => {
  it("keeps the usable items and drops the rest", () => {
    const proposed = coerceProposedChronology(
      "```json\n" +
        JSON.stringify({
          dayOne: null,
          scenes: [{ scene: 2, when: 3, past: null }, { scene: "", when: "1일째" }, { when: "2일째" }],
          events: [
            { id: "letter", when: "7년 전", what: " 하나가 편지를 숨긴다 ", who: ["hana", " "], learns: null, reveal: 2, tell: true },
            { when: "1일째", what: "" }
          ]
        }) +
        "\n```"
    )

    expect(proposed).toEqual({
      scenes: [{ scene: "2", when: "3", isPast: false, source: "", why: "" }],
      events: [{ id: "letter", when: "7년 전", what: "하나가 편지를 숨긴다", who: ["hana"], knows: [], learns: [], reveal: "2", source: "", why: "" }]
    })
    expect(coerceProposedChronology("모르겠습니다")).toEqual({ scenes: [], events: [] })
  })
})
