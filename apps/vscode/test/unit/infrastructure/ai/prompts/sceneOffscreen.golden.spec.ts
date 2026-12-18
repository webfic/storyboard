import { describe, expect, it } from "vitest"

import { SceneOffscreenPrompt, type SceneOffscreenPromptInput } from "../../../../../../../packages/story-ai/src/prompts/sceneOffscreen"

describe("SceneOffscreenPrompt golden (#339)", () => {
  const full: SceneOffscreenPromptInput = {
    characterNames: ["하나", "준"],
    placeNames: ["항구", "등대", "시장"],
    beats: ["1. 하나와 준이 항구에서 헤어진다.", "2. 하나가 혼자 등대에 오른다.", "3. 둘이 시장에서 다시 만난다."],
    gaps: ["- 준: 비트 2부터 비트 2까지 화면 밖 (앞: 비트 1 항구, 다시 나옴: 비트 3 시장)"],
    knownEvents: ["- 오전 9시 하나: 아침을 먹는다"]
  }

  it.each(["generic", "xs"] as const)("renders every block for the %s variant", (variant) => {
    expect(SceneOffscreenPrompt.build(full, variant)).toMatchSnapshot()
  })

  it.each(["generic", "xs"] as const)("leaves the places and the day's events out when there are none for the %s variant", (variant) => {
    const text: string = JSON.stringify(SceneOffscreenPrompt.build({ ...full, placeNames: [], knownEvents: [] }, variant))

    expect(text).not.toContain("[정해진 일]")
    expect(text).not.toContain("시장, ")
    expect(text).toContain("비트 2부터 비트 2까지 화면 밖")
  })
})
