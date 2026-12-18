import { describe, expect, it } from "vitest"

import { curveBetween, placeOnCircle } from "../../../../packages/story-ui/src/lib/relationGraphLayout"

const box = { width: 200, height: 200, margin: 20 }

describe("relation graph layout", () => {
  it("seats people around a circle, the first at the top, and a pair side by side", () => {
    expect(placeOnCircle(0, box)).toEqual([])
    expect(placeOnCircle(1, box)).toEqual([{ x: 100, y: 100 }])
    expect(placeOnCircle(2, box)).toEqual([
      { x: 20, y: 100 },
      { x: 180, y: 100 },
    ])
    expect(placeOnCircle(4, box)).toEqual([
      { x: 100, y: 20 },
      { x: 180, y: 100 },
      { x: 100, y: 180 },
      { x: 20, y: 100 },
    ])
  })

  it("bends a line to one side so lines in both directions do not overlap", () => {
    const there = curveBetween({ x: 0, y: 0 }, { x: 100, y: 0 }, { bend: 20, startGap: 0, endGap: 0, labelGap: 0 })
    const back = curveBetween({ x: 100, y: 0 }, { x: 0, y: 0 }, { bend: 20, startGap: 0, endGap: 0, labelGap: 0 })

    expect(there.path).toBe("M 0 0 Q 50 -20 100 0")
    expect(there.labelAt).toEqual({ x: 50, y: -10 })
    expect(back.labelAt).toEqual({ x: 50, y: 10 })
    expect(there.labelAnchor).toBe("middle")
  })

  it("sets a label on the side its line bends to", () => {
    const down = curveBetween({ x: 0, y: 0 }, { x: 0, y: 100 }, { bend: 20, startGap: 0, endGap: 0, labelGap: 0 })
    const up = curveBetween({ x: 0, y: 100 }, { x: 0, y: 0 }, { bend: 20, startGap: 0, endGap: 0, labelGap: 0 })

    expect(down.labelAnchor).toBe("start")
    expect(up.labelAnchor).toBe("end")
  })

  it("keeps the label off its line by the label gap", () => {
    const curve = curveBetween({ x: 0, y: 0 }, { x: 100, y: 0 }, { bend: 20, startGap: 0, endGap: 0, labelGap: 12 })

    expect(curve.labelAt).toEqual({ x: 50, y: -22 })
  })

  it("stops short of both people so the arrow head shows", () => {
    const curve = curveBetween({ x: 0, y: 0 }, { x: 100, y: 0 }, { bend: 0, startGap: 10, endGap: 15, labelGap: 0 })

    expect(curve.path).toBe("M 10 0 Q 50 0 85 0")
  })
})
