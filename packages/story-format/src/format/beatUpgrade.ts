import { z } from 'zod';

import { beatTimeSchema, type BeatTime } from '#format/element/beatTime';
import type { Beat } from '#format/element/scene';
import { readBeatTime } from '#format/format/beatTimeText';
import { parseYamlDocument, serializeBeatsFile } from '#format/format/bundleFiles';

interface WrittenBeat {
  readonly time?: string | BeatTime;
}

const writtenBeatListSchema: z.ZodType<readonly WrittenBeat[]> = z
  .array(z.object({ time: z.union([z.string().trim().min(1), beatTimeSchema]).optional() }).loose())
  .readonly();

const emptyListDocument: unknown[] = [];

export interface UpgradedBeatTime {
  readonly beat: number;
  readonly before: string;
  readonly after: BeatTime;
}

export interface UpgradedBeatsFile {
  readonly text: string;
  readonly times: readonly UpgradedBeatTime[];
}

export function upgradeBeatsFile(text: string, fileName: string): UpgradedBeatsFile {
  const written: readonly WrittenBeat[] = parseYamlDocument(
    text,
    fileName,
    writtenBeatListSchema,
    emptyListDocument,
  );
  const times: UpgradedBeatTime[] = [];
  let previous: BeatTime | undefined;

  const beats: unknown[] = written.map((beat, index) => {
    if (typeof beat.time !== 'string') {
      previous = beat.time ?? previous;
      return beat;
    }

    const after: BeatTime = readBeatTime(beat.time, {
      from: 'author',
      ...(previous === undefined ? {} : { previous }),
    });
    previous = after;
    times.push({ beat: index + 1, before: beat.time, after });
    return { ...beat, time: after };
  });

  return { text: times.length === 0 ? text : serializeBeatsFile(beats as readonly Beat[]), times };
}
