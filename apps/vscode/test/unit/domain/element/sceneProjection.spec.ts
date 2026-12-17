import { removeCardFromScene } from '@storyboard/story-model';
import { at } from '../../support/timedBeats';
import { describe, expect, it } from "vitest"

import { planSceneBundle, projectSceneFile, type SceneProjectionLookup } from '../../../../../../packages/story-scenes/src/rules/sceneProjection';
import type { SceneBundleContent } from '@storyboard/story-model';

const elia = "3f9a2c1e-6b0d-4e7a-9c11-0d2f5a8b7e44"
const sera = "7b1d0c2a-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
const school = "5a70c1d2-3e4f-4a5b-9c6d-7e8f9a0b1c2d"
const playground = "6b81d2e3-4f5a-4b6c-8d7e-8f9a0b1c2d3e"
const narrator = "e1f0a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5b"
const rooftop = "c2e8a1b4-9d7c-4e3f-a2b1-0c9d8e7f6a5b"

const slugById: Record<string, string> = { [elia]: "elia", [sera]: "sera", [school]: "school", [narrator]: "elia-first" }
const lookup: SceneProjectionLookup = {
  slugOf: (id) => slugById[id],
  idOf: (_kind, slug) => Object.entries(slugById).find(([, value]) => value === slug)?.[0],
  nameOf: (id) => (id === school ? "학교" : undefined)
}
const studio = { origin: "studio" as const }

const rooftopContent: SceneBundleContent = {
  header: { id: rooftop, slug: "rooftop", kind: "scene", title: "옥상", cast: [elia, sera], place: school },
  statements: [
    { facet: "purpose", value: "엘리아가 처음 무너진다", source: studio },
    { facet: "foreshadowing", value: "손끝이 떨린다", source: studio }
  ],
  beats: [{ text: "엘리아가 옥상 문을 민다" }, { text: "세라가 먼저 와 있다", cast: [elia, sera], place: school, time: at("방과 후") }],
  summaryText: "방과 후 옥상.\n"
}

describe("scene projection", () => {
  it("projects a scene bundle and its structure entry into the scene the pipeline reads", () => {
    const scene = projectSceneFile(
      rooftopContent,
      { stem: "002-rooftop", number: 2, entry: { scene: rooftop, thread: "jun", narrator, storyTime: 3 } },
      lookup
    )

    expect(scene).toMatchObject({ stem: "002-rooftop", order: 2, orderText: "002", slug: "rooftop", summaryText: "방과 후 옥상.\n" })
    expect(scene.card).toEqual({
      type: "scene",
      id: "002-rooftop",
      title: "옥상",
      characters: ["elia", "sera"],
      location: "school",
      thread: "jun",
      narrator: "elia-first",
      storyTime: 3,
      purpose: "엘리아가 처음 무너진다",
      foreshadowing: ["손끝이 떨린다"],
      summary: "방과 후 옥상.",
      beats: [{ text: "엘리아가 옥상 문을 민다" }, { text: "세라가 먼저 와 있다", cast: ["elia", "sera"], place: "학교", time: at("방과 후") }]
    })
    expect(scene.body).toContain("방과 후 옥상.")
  })

  it("reads a beat without a place as being in the scene's place once another beat is elsewhere (#337)", () => {
    const placesOf = (beats: SceneBundleContent["beats"]): (string | undefined)[] =>
      (projectSceneFile({ ...rooftopContent, beats }, { stem: "002-rooftop", number: 2 }, {
        ...lookup,
        nameOf: (id) => ({ [school]: "학교", [playground]: "운동장" })[id]
      }).card.beats ?? []).map((beat) => (typeof beat === "string" ? undefined : beat.place))

    expect(placesOf([{ text: "a" }, { text: "b", place: playground }, { text: "c" }])).toEqual(["학교", "운동장", "학교"])
    expect(placesOf([{ text: "a" }, { text: "b" }])).toEqual([undefined, undefined])
  })

  it("carries anchors, a beat set apart and off-screen entries both ways, with ids in the bundle and names in the card (#333, #330)", () => {
    const anchors = [{ kind: "appointment" as const, day: 1, clock: "19:00", what: "송별회", from: "author" as const }]
    const beats = [
      {
        text: "엘리아가 혼자 남는다", cast: [elia], aside: "meanwhile" as const,
        offscreen: [{ who: sera, place: school, doing: "열쇠를 찾는다", known: 3, from: "agent" as const }]
      }
    ]
    const content: SceneBundleContent = { ...rooftopContent, header: { ...rooftopContent.header, anchors }, beats }

    const scene = projectSceneFile(content, { stem: "002-rooftop", number: 2, entry: { scene: rooftop } }, lookup)
    expect(scene.card.anchors).toEqual(anchors)
    expect(scene.card.beats).toEqual([
      {
        text: "엘리아가 혼자 남는다", cast: ["elia"], aside: "meanwhile",
        offscreen: [{ who: "sera", place: "학교", doing: "열쇠를 찾는다", known: 3, from: "agent" }]
      }
    ])

    const planned = planSceneBundle(scene.card, {
      current: content,
      newId: "unused",
      slug: "rooftop",
      resolvers: {
        characterIdOf: (reference) => ({ elia, sera })[reference],
        placeIdOf: (reference) => ({ school, 학교: school })[reference]
      },
      narratorIdOf: () => undefined,
      source: studio
    })
    expect(planned.content.header).toEqual(content.header)
    expect(planned.content.beats).toEqual(beats)
  })

  it("drops the off-screen entries of a removed character and the place of a removed background (#330)", () => {
    const beats = [
      {
        text: "엘리아가 혼자 남는다", cast: [elia],
        offscreen: [{ who: sera, place: school, doing: "열쇠를 찾는다", known: false, from: "author" as const }]
      }
    ]

    const withoutSera = removeCardFromScene(rooftopContent.header, beats, sera)
    expect(withoutSera.beats).toEqual([{ text: "엘리아가 혼자 남는다", cast: [elia] }])
    const withoutSchool = removeCardFromScene({ ...rooftopContent.header, place: undefined }, beats, school)
    expect(withoutSchool.hasChanged).toBe(true)
    expect(withoutSchool.beats[0]?.offscreen).toEqual([{ who: sera, doing: "열쇠를 찾는다", known: false, from: "author" }])
  })

  it("plans a bundle back from a scene card, resolving cast and place by name, keeping the uuid and a beat place only where it differs", () => {
    const planned = planSceneBundle(
      {
        type: "scene",
        id: "002-rooftop",
        title: "옥상",
        characters: ["elia", "세라"],
        location: "school",
        thread: "jun",
        purpose: "엘리아가 처음 무너진다",
        beats: [
          "엘리아가 옥상 문을 민다",
          { text: "세라가 먼저 와 있다", cast: ["세라", "모르는 이"], place: "학교", time: at("방과 후") },
          { text: "둘이 운동장으로 내려간다", place: "운동장" }
        ]
      },
      {
        current: rooftopContent,
        newId: "unused",
        slug: "rooftop",
        resolvers: {
          characterIdOf: (reference) => ({ elia, 세라: sera })[reference],
          placeIdOf: (reference) => ({ school, 학교: school, 운동장: playground })[reference]
        },
        narratorIdOf: () => undefined,
        source: studio
      }
    )

    expect(planned.content.header).toEqual({ id: rooftop, slug: "rooftop", kind: "scene", title: "옥상", cast: [elia, sera], place: school })
    expect(planned.content.statements.map((line) => [line.facet, line.value])).toEqual([["purpose", "엘리아가 처음 무너진다"]])
    expect(planned.content.beats).toEqual([
      { text: "엘리아가 옥상 문을 민다" },
      { text: "세라가 먼저 와 있다", cast: [sera], time: at("방과 후") },
      { text: "둘이 운동장으로 내려간다", place: playground }
    ])
    expect(planned.placement).toEqual({ thread: "jun" })
    expect(planned.content.summaryText).toBe("방과 후 옥상.\n")
  })
})
