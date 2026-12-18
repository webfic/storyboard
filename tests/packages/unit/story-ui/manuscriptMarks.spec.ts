import { describe, expect, it } from "vitest"

import {
  completionPrefixOf,
  findNamedSpans,
  findSpanAt,
  splitByFindings,
} from "../../../../packages/story-ui/src/lib/manuscriptMarks"
import { groupScenesByChapter } from "../../../../packages/story-ui/src/lib/sceneChapters"
import type { SceneListItem } from "../../../../packages/story-ui/src/lib/types"

const finding = (start: number, end: number) =>
  ({ start, end, kind: "slop", message: "겹침", severity: "warning" }) as const

const scene = (stem: string, order: number): SceneListItem => ({
  stem,
  order,
  slug: stem,
  sceneUri: `file:///w/scene/${stem}.card`,
  status: "missing" as const,
  sceneMtime: 0,
})

describe("splitByFindings", () => {
  it("cuts the text around each finding and keeps the rest plain", () => {
    expect(splitByFindings("하나는 차가운 금속의 차가움을", [finding(4, 7)])).toEqual([
      { text: "하나는 ", start: 0 },
      { text: "차가운", start: 4, finding: finding(4, 7) },
      { text: " 금속의 차가움을", start: 7 },
    ])
  })

  it("skips findings that overlap an earlier one or fall outside the text", () => {
    const segments = splitByFindings("abcdef", [finding(1, 4), finding(2, 3), finding(5, 99)])
    expect(segments.map((segment) => segment.text)).toEqual(["a", "bcd", "ef"])
  })
})

describe("findNamedSpans", () => {
  it("finds every mention and prefers the longer name where two overlap", () => {
    const spans = findNamedSpans("서린과 서린아가 웃었다. 서린.", ["서린", "서린아"])
    expect(spans).toEqual([
      { start: 0, end: 2, name: "서린" },
      { start: 4, end: 7, name: "서린아" },
      { start: 14, end: 16, name: "서린" },
    ])
    expect(findSpanAt(spans, 5)?.name).toBe("서린아")
    expect(findSpanAt(spans, 8)).toBeUndefined()
  })
})

describe("completionPrefixOf", () => {
  it("takes at most the given number of characters before the caret", () => {
    expect(completionPrefixOf("0123456789", 7, 3)).toBe("456")
    expect(completionPrefixOf("0123", 2, 10)).toBe("01")
  })
})

describe("groupScenesByChapter", () => {
  it("follows the chapter plan and puts scenes no chapter names last, by number", () => {
    const groups = groupScenesByChapter(
      [scene("003-c", 3), scene("001-a", 1), scene("009-z", 9), scene("002-b", 2)],
      [
        { title: "1장", stems: ["001-a", "002-b"] },
        { title: "2장", stems: ["003-c", "004-missing"] },
      ]
    )
    expect(groups.map((group) => [group.title, group.scenes.map((item) => item.stem)])).toEqual([
      ["1장", ["001-a", "002-b"]],
      ["2장", ["003-c"]],
      [undefined, ["009-z"]],
    ])
  })
})
