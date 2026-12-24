import { describe, expect, it } from "vitest"

import {
  listBackgroundCardTexts,
  listCharacterCardTexts,
  type BackgroundCard,
  type CharacterCard
} from "@storyboard/story-format"

const elia: CharacterCard = {
  type: "character",
  id: "elia",
  name: "엘리아",
  aliases: ["등대지기"],
  attributes: { 키: "161cm", 직업: "등대지기", 비고: null },
  traits: ["느긋하다"],
  description: ["등대를 지킨다"],
  voice: ["반말"],
  catchphrases: ["물론이지"],
  desire: ["불을 지키고 싶다"],
  relations: [{ target: "jihoon", type: "친구", speech: "“야”라고 부른다" }, { target: "jun", type: "이웃" }],
  arc: "불을 끄기로 한다"
}

const yard: BackgroundCard = {
  type: "location",
  id: "yard",
  name: "등대 마당",
  aliases: ["마당"],
  description: ["솥이 놓여 있다"],
  characterIds: ["elia"],
  tags: ["바닷가"],
  time: "밤",
  weather: "안개",
  senses: ["짠 냄새"],
  layout: ["문은 북쪽"],
  rules: ["불을 끄지 않는다"]
}

describe("the texts an author wrote on a card", () => {
  it("lists every text of a character and leaves out ids and empty fields", () => {
    const text: string = listCharacterCardTexts(elia).join("\n")

    for (const written of [
      "엘리아", "등대지기", "161cm", "느긋하다", "등대를 지킨다", "반말", "물론이지",
      "불을 지키고 싶다", "친구", "“야”라고 부른다", "이웃", "불을 끄기로 한다"
    ]) {
      expect(text).toContain(written)
    }
    expect(text).not.toContain("jihoon")
    expect(text).not.toContain("비고")
    expect(listCharacterCardTexts({ type: "character", id: "jun", name: "준" })).toEqual(["준"])
  })

  it("lists every text of a background", () => {
    expect(listBackgroundCardTexts(yard)).toEqual([
      "등대 마당", "마당", "솥이 놓여 있다", "바닷가", "밤", "안개", "짠 냄새", "문은 북쪽", "불을 끄지 않는다"
    ])
  })
})
