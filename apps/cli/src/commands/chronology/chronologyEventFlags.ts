import { flagBoolean, flagString, type ParsedArguments } from '@/cliArguments';
import type { ChronologyEventFields } from '@storyboard/story-app';

export const chronologyEventFlagNames: readonly string[] = [
  'when',
  'what',
  'who',
  'place',
  'knows',
  'learns',
  'reveal',
  'tell',
];

function listOf(value: string | undefined): readonly string[] | undefined {
  return value
    ?.split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function readChronologyEventFields(args: ParsedArguments): ChronologyEventFields {
  const text = (name: string): string | undefined => flagString(args.flags, name);
  const list = (name: string): readonly string[] | undefined => listOf(text(name));
  const when: string | undefined = text('when');
  const what: string | undefined = text('what');
  const who: readonly string[] | undefined = list('who');
  const place: string | undefined = text('place');
  const knows: readonly string[] | undefined = list('knows');
  const learns: readonly string[] | undefined = list('learns');
  const reveal: string | undefined = text('reveal');

  return {
    ...(when === undefined ? {} : { when }),
    ...(what === undefined ? {} : { what }),
    ...(who === undefined ? {} : { who }),
    ...(place === undefined ? {} : { place }),
    ...(knows === undefined ? {} : { knows }),
    ...(learns === undefined ? {} : { learns }),
    ...(reveal === undefined ? {} : { reveal }),
    ...('tell' in args.flags ? { tell: flagBoolean(args.flags, 'tell') } : {}),
  };
}
