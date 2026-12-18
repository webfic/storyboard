import { describe, expect, it } from "vitest"

import { manuscriptFileNameOf } from "../../../../packages/story-ui/src/lib/manuscriptDownload"

describe("manuscript file name", () => {
  it("names the file after the work and drops characters a file system refuses", () => {
    expect(manuscriptFileNameOf("달빛 서점")).toBe("달빛 서점.md")
    expect(manuscriptFileNameOf("  밤/낮: 두 개의 길?  ")).toBe("밤 낮 두 개의 길.md")
    expect(manuscriptFileNameOf("")).toBe("manuscript.md")
  })
})
