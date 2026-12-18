import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import { Network } from 'lucide-react';
import React, { useMemo } from 'react';

import { EmptyState } from '#ui/components/ui/EmptyState';
import {
  curveBetween,
  placeOnCircle,
  type GraphBox,
  type GraphPoint,
  type RelationCurve,
} from '#ui/lib/relationGraphLayout';

type RelationGraphData = StoryboardResponsePayload<'cards.relations'>;
type RelationPerson = RelationGraphData['people'][number];
type Relation = RelationGraphData['relations'][number];

export interface RelationGraphProps {
  readonly graph: RelationGraphData;
  readonly onOpenPerson: (slug: string) => void;
}

const graphBox: GraphBox = { width: 640, height: 440, margin: 70 };
const nodeRadius: number = 30;
const arrowGap: number = 6;
const labelGapFromLine: number = 12;
const curveBend: number = 28;
const labelLength: number = 10;

export function RelationGraph({ graph, onOpenPerson }: RelationGraphProps): React.ReactElement {
  const seats: ReadonlyMap<string, GraphPoint> = useMemo(() => {
    const points: GraphPoint[] = placeOnCircle(graph.people.length, graphBox);
    return new Map(
      graph.people.map((person: RelationPerson, seat: number): [string, GraphPoint] => [
        person.id,
        points[seat] ?? { x: 0, y: 0 },
      ]),
    );
  }, [graph.people]);

  if (graph.people.length === 0) {
    return (
      <EmptyState
        icon={Network}
        title="아직 인물 카드가 없습니다"
        description="인물 카드를 만들고 «관계»를 적으면 여기에 관계도가 그려집니다."
      />
    );
  }

  return (
    <figure className="m-0 flex flex-col gap-2">
      <svg
        role="img"
        aria-label="인물 관계도"
        viewBox={`0 0 ${graphBox.width} ${graphBox.height}`}
        className="w-full max-w-3xl self-center rounded-lg border border-sb-border bg-sb-bg-widget"
      >
        <defs>
          <marker
            id="relation-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" className="fill-sb-fg-muted" />
          </marker>
        </defs>
        {graph.relations.map((relation: Relation, relationIndex: number) => (
          <RelationLine
            key={`${relation.fromId}-${relation.toId}-${relationIndex}`}
            relation={relation}
            seats={seats}
          />
        ))}
        {graph.people.map((person: RelationPerson) => (
          <PersonNode
            key={person.id}
            person={person}
            at={seats.get(person.id)}
            onOpen={onOpenPerson}
          />
        ))}
      </svg>
      <figcaption className="text-center text-xs text-sb-fg-muted">
        {graph.relations.length === 0
          ? '아직 적힌 관계가 없습니다. 인물 카드의 «관계»에 상대와의 관계를 적으세요.'
          : `관계 ${graph.relations.length}개 · 화살표는 «누가 누구를 어떻게 보는지»입니다. 인물을 누르면 그 카드를 엽니다.`}
      </figcaption>
    </figure>
  );
}

function RelationLine({
  relation,
  seats,
}: {
  readonly relation: Relation;
  readonly seats: ReadonlyMap<string, GraphPoint>;
}): React.ReactElement | null {
  const from: GraphPoint | undefined = seats.get(relation.fromId);
  const to: GraphPoint | undefined = seats.get(relation.toId);
  if (from === undefined || to === undefined || relation.fromId === relation.toId) {
    return null;
  }
  const curve: RelationCurve = curveBetween(from, to, {
    bend: curveBend,
    startGap: nodeRadius,
    endGap: nodeRadius + arrowGap,
    labelGap: labelGapFromLine,
  });
  const shortText: string =
    relation.text.length > labelLength ? `${relation.text.slice(0, labelLength)}…` : relation.text;

  return (
    <g>
      <title>{relation.text}</title>
      <path
        d={curve.path}
        fill="none"
        strokeWidth={1.5}
        className="stroke-sb-fg-muted"
        markerEnd="url(#relation-arrow)"
      />
      <text
        x={curve.labelAt.x}
        y={curve.labelAt.y}
        textAnchor={curve.labelAnchor}
        dominantBaseline="middle"
        fontSize={12}
        strokeWidth={4}
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-sb-fg stroke-sb-bg-widget"
      >
        {shortText}
      </text>
    </g>
  );
}

function PersonNode({
  person,
  at,
  onOpen,
}: {
  readonly person: RelationPerson;
  readonly at: GraphPoint | undefined;
  readonly onOpen: (slug: string) => void;
}): React.ReactElement | null {
  if (at === undefined) {
    return null;
  }
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${person.name} 카드 열기`}
      className="cursor-pointer outline-none"
      onClick={() => onOpen(person.slug)}
      onKeyDown={(event: React.KeyboardEvent<SVGGElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
          onOpen(person.slug);
        }
      }}
    >
      <circle
        cx={at.x}
        cy={at.y}
        r={nodeRadius}
        strokeWidth={person.role === 'main' ? 2.5 : 1.5}
        className={
          person.role === 'main'
            ? 'fill-sb-bg stroke-sb-accent-background'
            : 'fill-sb-bg stroke-sb-border'
        }
      />
      <text
        x={at.x}
        y={at.y}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={13}
        className="fill-sb-fg"
      >
        {person.name}
      </text>
    </g>
  );
}
