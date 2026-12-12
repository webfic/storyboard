import { describe, expect, it } from "vitest"

import { joinCardText } from '@storyboard/story-format';

describe("joinCardText", () => {
  it("returns an empty string for undefined or empty input", () => {
    expect(joinCardText(undefined)).toBe("")
    expect(joinCardText([])).toBe("")
  })

  it("joins list items with newlines", () => {
    expect(joinCardText(["느린 말투로 말한다", "어조에 농담을 섞는다"])).toBe(
      "느린 말투로 말한다\n어조에 농담을 섞는다"
    )
  })
})
