import type { OffscreenEntry, SceneBeatDetail, ValueOrigin } from '@storyboard/story-format';

export interface OffscreenChange {
  readonly who: string;
  readonly doing?: string;
  readonly place?: string;
  readonly known?: boolean | number;
}

export interface OffscreenEditRequest {
  readonly beat: SceneBeatDetail;
  readonly beatNumber: number;
  readonly beatCount: number;
  readonly origin: ValueOrigin;
}

export type OffscreenEditResult =
  | { readonly ok: true; readonly entries: readonly OffscreenEntry[] }
  | { readonly ok: false; readonly message: string };

function refuse(message: string): OffscreenEditResult {
  return { ok: false, message };
}

function isKeptFromAgent(entry: OffscreenEntry | undefined, origin: ValueOrigin): boolean {
  return entry?.from === 'author' && origin !== 'author';
}

export function writeOffscreenEntry(
  { beat, beatNumber, beatCount, origin }: OffscreenEditRequest,
  change: OffscreenChange,
): OffscreenEditResult {
  const entries: readonly OffscreenEntry[] = beat.offscreen ?? [];
  const current: OffscreenEntry | undefined = entries.find(({ who }) => who === change.who);
  const doing: string | undefined = change.doing ?? current?.doing;
  const place: string | undefined = change.place ?? current?.place;
  const known: boolean | number = change.known ?? current?.known ?? false;

  if (isKeptFromAgent(current, origin)) {
    return refuse(`비트 ${beatNumber}번의 ${change.who} 항목은 작가가 적은 것이라 바꾸지 않습니다.`);
  }
  if (beat.cast?.includes(change.who) === true) {
    return refuse(`${change.who} 은(는) 비트 ${beatNumber}번에 나옵니다. 화면 밖 항목은 나오지 않는 인물에게만 답니다.`);
  }
  if (doing === undefined) {
    return refuse('화면 밖에서 무엇을 하는지 --doing 으로 적어 주세요.');
  }
  if (typeof known === 'number' && (known < beatNumber || known > beatCount)) {
    return refuse(`--known 의 비트 번호는 ${beatNumber}에서 ${beatCount} 사이여야 합니다: ${known}`);
  }

  const written: OffscreenEntry = {
    who: change.who,
    ...(place === undefined ? {} : { place }),
    doing,
    known,
    from: origin,
  };
  return {
    ok: true,
    entries:
      current === undefined
        ? [...entries, written]
        : entries.map((entry) => (entry === current ? written : entry)),
  };
}

export function removeOffscreenEntries(
  { beat, beatNumber, origin }: OffscreenEditRequest,
  who: string | undefined,
): OffscreenEditResult {
  const entries: readonly OffscreenEntry[] = beat.offscreen ?? [];
  const removed: readonly OffscreenEntry[] = entries.filter((entry) => who === undefined || entry.who === who);
  const kept: OffscreenEntry | undefined = removed.find((entry) => isKeptFromAgent(entry, origin));

  return kept === undefined
    ? { ok: true, entries: entries.filter((entry) => !removed.includes(entry)) }
    : refuse(`비트 ${beatNumber}번의 ${kept.who} 항목은 작가가 적은 것이라 지우지 않습니다.`);
}
