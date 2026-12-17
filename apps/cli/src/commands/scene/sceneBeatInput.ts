import { flagString } from '@/cliArguments';
import type { RawArguments } from '@/cliArguments';
import type { OffscreenChange, SceneBeatChanges } from '@storyboard/story-app';
import { beatAsides, type BeatAside } from '@storyboard/story-format';

export type BeatNumberReading = { readonly beatNumber: number } | { readonly problem: string } | undefined;

export type BeatChangesReading = { readonly changes: SceneBeatChanges } | { readonly problem: string };

const breakValues: Readonly<Record<string, boolean>> = { true: true, false: false };

export function readBeatNumber(args: Pick<RawArguments, 'flags'>): BeatNumberReading {
  const raw: string | undefined = flagString(args.flags, 'beat');
  if (raw === undefined) {
    return undefined;
  }

  const beatNumber: number = Number(raw);
  const isPositiveInteger: boolean = Number.isInteger(beatNumber) && beatNumber > 0;
  return isPositiveInteger ? { beatNumber } : { problem: `--beat 는 1 이상의 정수여야 합니다: ${raw}` };
}

function splitCastList(raw: string): string[] {
  return raw
    .split(',')
    .map((reference) => reference.trim())
    .filter((reference) => reference.length > 0);
}

type KnownReading = { readonly known?: boolean | number } | { readonly problem: string };

type OffscreenReading = { readonly offscreen?: OffscreenChange } | { readonly problem: string };

const knownValues: Readonly<Record<string, boolean>> = { true: true, false: false };
const offscreenDetailFlags: readonly string[] = ['doing', 'at', 'known'];

function readKnown(raw: string | undefined): KnownReading {
  if (raw === undefined) {
    return {};
  }

  const known: boolean | number = knownValues[raw] ?? Number(raw);
  const isReadable: boolean = typeof known === 'boolean' || (Number.isInteger(known) && known > 0);
  return isReadable ? { known } : { problem: `--known 은 true, false 나 비트 번호여야 합니다: ${raw}` };
}

function readOffscreen({ flags }: Pick<RawArguments, 'flags'>): OffscreenReading {
  const who: string | undefined = flagString(flags, 'offscreen');
  const doing: string | undefined = flagString(flags, 'doing');
  const place: string | undefined = flagString(flags, 'at');
  const known: KnownReading = readKnown(flagString(flags, 'known'));
  if ('problem' in known) {
    return known;
  }
  if (who === undefined) {
    const hasDetail: boolean = offscreenDetailFlags.some((name) => flagString(flags, name) !== undefined);
    return hasDetail ? { problem: '--doing, --at, --known 은 --offscreen <인물> 과 함께 씁니다.' } : {};
  }

  return {
    offscreen: {
      who,
      ...(doing === undefined ? {} : { doing }),
      ...(place === undefined ? {} : { place }),
      ...known,
    },
  };
}

export function readBeatChanges(args: Pick<RawArguments, 'flags'>): BeatChangesReading {
  const text: string | undefined = flagString(args.flags, 'text');
  const cast: string | undefined = flagString(args.flags, 'cast');
  const place: string | undefined = flagString(args.flags, 'place');
  const time: string | undefined = flagString(args.flags, 'time');
  const rawBreak: string | undefined = flagString(args.flags, 'break');
  const shouldBreak: boolean | undefined = rawBreak === undefined ? undefined : breakValues[rawBreak];

  if (rawBreak !== undefined && shouldBreak === undefined) {
    return { problem: `--break 는 true 나 false 여야 합니다: ${rawBreak}` };
  }

  const rawAside: string | undefined = flagString(args.flags, 'aside');
  const aside: BeatAside | undefined = beatAsides.find((value) => value === rawAside);
  if (rawAside !== undefined && aside === undefined) {
    return { problem: `--aside 는 ${beatAsides.join(' 나 ')} 여야 합니다: ${rawAside}` };
  }

  const offscreen: OffscreenReading = readOffscreen(args);
  if ('problem' in offscreen) {
    return offscreen;
  }

  const changes: SceneBeatChanges = {
    ...(text === undefined ? {} : { text }),
    ...(cast === undefined ? {} : { cast: splitCastList(cast) }),
    ...(place === undefined ? {} : { place }),
    ...(time === undefined ? {} : { time }),
    ...(aside === undefined ? {} : { aside }),
    ...offscreen,
    ...(shouldBreak === undefined ? {} : { break: shouldBreak }),
  };
  return Object.keys(changes).length === 0
    ? { problem: '바꿀 항목(--text, --cast, --place, --time, --aside, --offscreen, --break)을 하나 이상 지정해 주세요.' }
    : { changes };
}
