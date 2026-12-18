import { describe, expect, it } from "vitest"

import type { ElementBundle } from "@storyboard/story-contracts"
import type { Statement } from "@storyboard/story-format"

import { buildCardRelationGraph } from "../../../../../packages/story-app/src/cards/cardRelationGraph"

const elia = "3f9a2c1e-6b0d-4e7a-9c11-0d2f5a8b7e44"
const sera = "7b1d0c2a-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
const ghost = "e1f0a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5b"
const studio = { origin: "studio" as const, session: "s1" }

function character(id: string, slug: string, name: string, statements: Statement[]): ElementBundle {
  return {
    kind: "character",
    path: `/work/character/${slug}.card`,
    header: { id, slug, kind: "character", name, role: "main" },
    statements,
    cardHash: slug,
  }
}

describe("card relation graph", () => {
  it("draws a line for each relation between two people of the work", () => {
    const graph = buildCardRelationGraph([
      character(elia, "elia", "엘리아", [
        { facet: "relation", about: sera, value: "소꿉친구", source: studio },
        { facet: "speech", about: sera, value: "반말", source: studio },
        { facet: "relation", about: ghost, value: "사라진 오빠", source: studio },
      ]),
      character(sera, "sera", "세라", [{ facet: "relation", about: elia, value: "라이벌", source: studio }]),
    ])

    expect(graph.people).toEqual([
      { id: elia, slug: "elia", name: "엘리아", role: "main" },
      { id: sera, slug: "sera", name: "세라", role: "main" },
    ])
    expect(graph.relations).toEqual([
      { fromId: elia, toId: sera, text: "소꿉친구" },
      { fromId: sera, toId: elia, text: "라이벌" },
    ])
  })

  it("has no lines when nobody names a relation", () => {
    expect(buildCardRelationGraph([character(elia, "elia", "엘리아", [])]).relations).toEqual([])
  })
})
