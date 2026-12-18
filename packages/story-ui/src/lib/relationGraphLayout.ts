export interface GraphPoint {
  readonly x: number;
  readonly y: number;
}

export interface GraphBox {
  readonly width: number;
  readonly height: number;
  readonly margin: number;
}

export type LabelAnchor = 'start' | 'middle' | 'end';

export interface RelationCurve {
  readonly path: string;
  readonly labelAt: GraphPoint;
  readonly labelAnchor: LabelAnchor;
}

export interface CurveShape {
  readonly bend: number;
  readonly startGap: number;
  readonly endGap: number;
  readonly labelGap: number;
}

const topSeatAngle: number = -Math.PI / 2;
const leftSeatAngle: number = Math.PI;
const quarter: number = 0.25;
const half: number = 0.5;
const sidewaysLabelShare: number = 0.5;

export function placeOnCircle(count: number, box: GraphBox): GraphPoint[] {
  const center: GraphPoint = { x: box.width / 2, y: box.height / 2 };
  if (count <= 1) {
    return count === 1 ? [center] : [];
  }
  const radius: number = Math.min(box.width, box.height) / 2 - box.margin;
  const isPair: boolean = count === 2;
  const firstSeatAngle: number = isPair ? leftSeatAngle : topSeatAngle;
  return Array.from({ length: count }, (_unused: unknown, seat: number): GraphPoint => {
    const angle: number = firstSeatAngle + (2 * Math.PI * seat) / count;
    return {
      x: roundTenth(center.x + radius * Math.cos(angle)),
      y: roundTenth(center.y + radius * Math.sin(angle)),
    };
  });
}

export function curveBetween(from: GraphPoint, to: GraphPoint, shape: CurveShape): RelationCurve {
  const length: number = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const along: GraphPoint = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const leftOfAlong: GraphPoint = { x: along.y, y: -along.x };
  const middle: GraphPoint = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const control: GraphPoint = {
    x: middle.x + leftOfAlong.x * shape.bend,
    y: middle.y + leftOfAlong.y * shape.bend,
  };
  const start: GraphPoint = stepToward(from, control, shape.startGap);
  const end: GraphPoint = stepToward(to, control, shape.endGap);

  return {
    path: `M ${roundTenth(start.x)} ${roundTenth(start.y)} Q ${roundTenth(control.x)} ${roundTenth(control.y)} ${roundTenth(end.x)} ${roundTenth(end.y)}`,
    labelAt: {
      x: roundTenth(quarter * start.x + half * control.x + quarter * end.x + leftOfAlong.x * shape.labelGap),
      y: roundTenth(quarter * start.y + half * control.y + quarter * end.y + leftOfAlong.y * shape.labelGap),
    },
    labelAnchor: labelAnchorAwayFrom(leftOfAlong),
  };
}

function labelAnchorAwayFrom(bendDirection: GraphPoint): LabelAnchor {
  if (bendDirection.x > sidewaysLabelShare) {
    return 'start';
  }
  return bendDirection.x < -sidewaysLabelShare ? 'end' : 'middle';
}

function stepToward(point: GraphPoint, target: GraphPoint, distance: number): GraphPoint {
  const length: number = Math.hypot(target.x - point.x, target.y - point.y) || 1;
  return {
    x: point.x + ((target.x - point.x) / length) * distance,
    y: point.y + ((target.y - point.y) / length) * distance,
  };
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
