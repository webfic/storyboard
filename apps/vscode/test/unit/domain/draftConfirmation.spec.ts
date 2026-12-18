import { describe, expect, it } from "vitest"

import { coerceStoryStateUpdate } from "@storyboard/story-contracts"
import {
  addStoryStateEntries,
  mergeStoryState,
  removeStoryStateEntries,
  withOpenCount,
  type StoryState,
  type StoryStateEntry
} from "../../../../../packages/story-format/src/format/storyState"
import {
  confirmationEntry,
  parseDraftConfirmationBook,
  readConfirmationOrigin,
  serializeDraftConfirmationBook,
  splitConfirmationItems,
  type DraftConfirmationBook,
  type DraftConfirmationItem
} from "../../../../../packages/story-format/src/format/draftConfirmation"

function item(id: string, section: DraftConfirmationItem["section"], origin: DraftConfirmationItem["origin"]): DraftConfirmationItem {
  return { id, section, text: `${id} 내용`, origin }
}

function state(entries: readonly StoryStateEntry[], openCounts?: ReadonlyMap<number, number>): StoryState {
  return {
    throughSceneOrder: 3,
    sceneInputHashes: new Map([[1, "h1"], [2, "h2"]]),
    entries,
    ...(openCounts === undefined ? {} : { openCounts })
  }
}

describe("draft confirmation (#339 step 10)", () => {
  it("reads where an item came from, and calls anything unknown new", () => {
    expect(readConfirmationOrigin("beat 3")).toEqual({ kind: "beat", beat: 3 })
    expect(readConfirmationOrigin("비트 2")).toEqual({ kind: "beat", beat: 2 })
    expect(readConfirmationOrigin("card")).toEqual({ kind: "card" })
    expect(readConfirmationOrigin("secret")).toEqual({ kind: "secret" })
    expect(readConfirmationOrigin("어딘가")).toEqual({ kind: "new" })
    expect(readConfirmationOrigin(undefined)).toEqual({ kind: "new" })
  })

  it("asks only what is new, bundles new motifs, hides secrets and passes the rest", () => {
    const split = splitConfirmationItems([
      item("c1", "facts", { kind: "beat", beat: 1 }),
      item("c2", "facts", { kind: "new" }),
      item("c3", "revealed", { kind: "secret" }),
      item("c4", "motifs", { kind: "new" }),
      item("c5", "motifs", { kind: "new" }),
      item("c6", "relations", { kind: "taken" })
    ])

    expect(split.passed.map(({ id }) => id)).toEqual(["c1", "c6"])
    expect(split.hidden.map(({ id }) => id)).toEqual(["c3"])
    expect(split.questions.map((question) => [question.id, question.kind])).toEqual([
      ["c2", "item"],
      ["motifs", "motifs"]
    ])
  })

  it("asks a single new motif on its own", () => {
    const split = splitConfirmationItems([item("c1", "motifs", { kind: "new" })])

    expect(split.questions).toEqual([{ id: "c1", kind: "item", item: item("c1", "motifs", { kind: "new" }) }])
  })

  it("keeps the book through the cache file and refuses a broken one", () => {
    const book: DraftConfirmationBook = {
      scene: "scene-uuid",
      open: [{ id: "c2", kind: "item", item: { ...item("c2", "facts", { kind: "new" }), at: 2, when: "1일째 밤", witnesses: ["hana"] } }],
      passed: [item("c1", "facts", { kind: "beat", beat: 1 })],
      dropped: [],
      isReviewed: false,
      received: [{ scene: "other", item: "c4" }]
    }

    expect(parseDraftConfirmationBook(serializeDraftConfirmationBook(book))).toEqual(book)
    expect(parseDraftConfirmationBook("{")).toBeUndefined()
    expect(parseDraftConfirmationBook(JSON.stringify({ scene: "x" }))).toBeUndefined()
  })

  it("turns an answer into a ledger entry of that scene", () => {
    expect(confirmationEntry({ ...item("c2", "facts", { kind: "new" }), witnesses: ["hana"] }, 4)).toEqual({
      section: "facts",
      text: "c2 내용",
      throughScene: 4,
      witnesses: ["hana"]
    })
  })

  it("adds and removes entries without touching the seals, and keeps other scenes' open counts on a merge", () => {
    const entry: StoryStateEntry = { section: "facts", text: "하나는 등대지기의 손녀다", throughScene: 1 }
    const added: StoryState = addStoryStateEntries(state([]), [entry, entry])

    expect(added.entries).toEqual([entry])
    expect(added.sceneInputHashes).toEqual(new Map([[1, "h1"], [2, "h2"]]))
    expect(removeStoryStateEntries(added, [entry]).entries).toEqual([])

    const counted: StoryState = withOpenCount(withOpenCount(state([]), 1, 2), 2, 1)
    expect(counted.openCounts).toEqual(new Map([[1, 2], [2, 1]]))
    expect(withOpenCount(counted, 1, 0).openCounts).toEqual(new Map([[2, 1]]))
    expect(mergeStoryState(counted, [], 2, "h2b").openCounts).toEqual(new Map([[1, 2]]))
  })

  it("reads from, at and when from the extraction, and leaves them out when absent", () => {
    const items = coerceStoryStateUpdate(
      JSON.stringify({
        facts: [{ text: "하나가 항구에 선다", from: "beat 1", at: "2", when: "1일째 밤" }, "하나는 열쇠를 숨긴다"]
      })
    )

    expect(items[0]).toMatchObject({ section: "facts", text: "하나가 항구에 선다", origin: "beat 1", at: 2, when: "1일째 밤" })
    expect(items[1]).toEqual({ section: "facts", text: "하나는 열쇠를 숨긴다" })
  })
})
