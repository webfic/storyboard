import React from 'react';

import type {
  ChronologyBoard,
  ChronologyBoardDay,
  ChronologyBoardItem,
  ChronologyBoardPerson,
} from '@storyboard/story-contracts';

export type ChronologyTableProps = {
  readonly board: ChronologyBoard;
  readonly personId?: string;
  readonly onOpen: (path: string) => void;
};

type ItemChipProps = {
  readonly item: ChronologyBoardItem;
  readonly chronologyPath: string;
  readonly onOpen: (path: string) => void;
};

const linkClass: string =
  'cursor-pointer border-0 bg-transparent p-0 text-left text-sb-fg-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-sb-border-focus';

function itemsOf(
  day: ChronologyBoardDay,
  personId: string | undefined,
): readonly ChronologyBoardItem[] {
  return personId === undefined ? day.items : day.items.filter(({ who }) => who.includes(personId));
}

function describeMarks(item: ChronologyBoardItem): string {
  return [
    item.isFlashback ? '회상' : '',
    item.isAgent ? '에이전트' : '',
    item.revealedIn === undefined ? '' : `${item.revealedIn}에서 밝혀짐`,
  ]
    .filter((mark) => mark.length > 0)
    .join(' · ');
}

function ItemChip({ item, chronologyPath, onOpen }: ItemChipProps): React.ReactElement {
  const kindLabel: string = item.kind === 'scene' ? '씬' : '사건';
  const marks: string = describeMarks(item);
  const path: string = item.path ?? chronologyPath;

  return (
    <li className="flex flex-col gap-0.5 rounded border border-sb-border bg-sb-bg-widget px-2 py-1.5">
      <button
        type="button"
        className={`${linkClass} font-medium`}
        aria-label={`${kindLabel} ${item.id} 열기`}
        onClick={(): void => onOpen(path)}
      >
        <span className="mr-1 text-xs text-sb-fg-muted">{kindLabel}</span>
        {item.id}
      </button>
      {item.title.length === 0 ? null : <span className="text-sb-fg">{item.title}</span>}
      <span className="flex flex-wrap gap-x-1.5 text-xs text-sb-fg-muted">
        {item.time.length === 0 ? null : <span>{item.time}</span>}
        {item.place === undefined ? null : item.place.path === undefined ? (
          <span>{item.place.name}</span>
        ) : (
          <button
            type="button"
            className={`${linkClass} text-xs`}
            aria-label={`${item.place.name} 카드 열기`}
            onClick={(): void => onOpen(item.place?.path ?? '')}
          >
            {item.place.name}
          </button>
        )}
        {marks.length === 0 ? null : <span>{marks}</span>}
      </span>
    </li>
  );
}

function ItemList({
  items,
  chronologyPath,
  onOpen,
}: {
  readonly items: readonly ChronologyBoardItem[];
  readonly chronologyPath: string;
  readonly onOpen: (path: string) => void;
}): React.ReactElement | null {
  if (items.length === 0) {
    return null;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((item) => (
        <ItemChip
          key={`${item.kind}:${item.id}`}
          item={item}
          chronologyPath={chronologyPath}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}

export function ChronologyTable({
  board,
  personId,
  onOpen,
}: ChronologyTableProps): React.ReactElement {
  const people: readonly ChronologyBoardPerson[] =
    personId === undefined ? board.people : board.people.filter(({ id }) => id === personId);
  const days: readonly ChronologyBoardDay[] = board.days.filter(
    (day) => itemsOf(day, personId).length > 0,
  );
  const hasOthers: boolean =
    personId === undefined &&
    board.days.some((day) => day.items.some(({ who }) => who.length === 0));
  const cellClass: string = 'min-w-[12rem] border border-sb-border p-1.5 align-top';

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 border border-sb-border bg-sb-bg p-1.5 text-left font-medium"
            >
              날
            </th>
            {people.map((person) => (
              <th
                key={person.id}
                scope="col"
                className="border border-sb-border p-1.5 text-left font-medium"
              >
                {person.path === undefined ? (
                  person.name
                ) : (
                  <button
                    type="button"
                    className={linkClass}
                    aria-label={`${person.name} 카드 열기`}
                    onClick={(): void => onOpen(person.path ?? '')}
                  >
                    {person.name}
                  </button>
                )}
              </th>
            ))}
            {hasOthers ? (
              <th
                scope="col"
                className="border border-sb-border p-1.5 text-left font-medium text-sb-fg-muted"
              >
                인물 없음
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.label}>
              <th
                scope="row"
                className="sticky left-0 border border-sb-border bg-sb-bg p-1.5 text-left align-top font-medium"
              >
                {day.label}
              </th>
              {people.map((person) => (
                <td key={person.id} className={cellClass}>
                  <ItemList
                    items={day.items.filter(({ who }) => who.includes(person.id))}
                    chronologyPath={board.chronologyPath}
                    onOpen={onOpen}
                  />
                </td>
              ))}
              {hasOthers ? (
                <td className={cellClass}>
                  <ItemList
                    items={day.items.filter(({ who }) => who.length === 0)}
                    chronologyPath={board.chronologyPath}
                    onOpen={onOpen}
                  />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
