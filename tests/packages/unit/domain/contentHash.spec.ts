import { createHash, randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"

import { Sha256, sha256Hex } from "../../../../packages/story-model/src/domain/contentHash"

function nodeSha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex")
}

describe("sha256Hex", () => {
  it("matches the published digests of the empty string and abc", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })

  it.each([1, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 1000])(
    "matches node:crypto for %i bytes around the block edges",
    (length) => {
      const bytes: Uint8Array = randomBytes(length)
      expect(sha256Hex(bytes)).toBe(nodeSha256Hex(bytes))
    }
  )

  it("encodes text as UTF-8 like node:crypto, including Korean and a lone surrogate", () => {
    for (const text of ["서린은 문을 열었다.", "emoji 🌙 and 한글", "\ud800 alone", "a\0b"]) {
      expect(sha256Hex(text)).toBe(nodeSha256Hex(text))
    }
  })

  it("gives the same digest when the input arrives in several updates", () => {
    const text: string = "card".repeat(40)
    const digest: string = new Sha256().update(text.slice(0, 7)).update(text.slice(7, 70)).update(text.slice(70)).digestHex()
    expect(digest).toBe(nodeSha256Hex(text))
  })

  it("matches node:crypto on a large input", () => {
    const bytes: Uint8Array = randomBytes(300_000)
    expect(sha256Hex(bytes)).toBe(nodeSha256Hex(bytes))
  })
})
