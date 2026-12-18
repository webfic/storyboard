import type { OffscreenEntry } from '#format/element/beatTime';
import type { SceneBeat, SceneBeatDetail } from '#format/format/scene';

export interface OffscreenStretch {
  readonly entry: OffscreenEntry;
  readonly first: number;
  readonly end?: number;
}

export interface OffscreenTelling {
  readonly hasOffscreen: boolean;
  linesAt(index: number): string[];
  listForCheck(): string[];
}

const clipLength: number = 30;

function detailOf(beat: SceneBeat | undefined): SceneBeatDetail | undefined {
  return beat === undefined ? undefined : typeof beat === 'string' ? { text: beat } : beat;
}

function clip(beat: SceneBeat | undefined): string {
  const text: string = detailOf(beat)?.text.replace(/\s+/g, ' ').trim() ?? '';
  return text.length > clipLength ? `${text.slice(0, clipLength)}…` : text;
}

function endOf(beats: readonly SceneBeat[], who: string, first: number): number | undefined {
  const end: number = beats.findIndex((beat, index) => {
    const detail: SceneBeatDetail | undefined = detailOf(beat);
    const isBack: boolean = (detail?.cast ?? []).includes(who);
    const isRetold: boolean = (detail?.offscreen ?? []).some((entry) => entry.who === who);
    return index > first && (isBack || isRetold);
  });
  return end < 0 ? undefined : end;
}

export function listOffscreenStretches(beats: readonly SceneBeat[]): OffscreenStretch[] {
  return beats.flatMap((beat, first) =>
    (detailOf(beat)?.offscreen ?? []).map((entry): OffscreenStretch => {
      const end: number | undefined = endOf(beats, entry.who, first);
      return { entry, first, ...(end === undefined ? {} : { end }) };
    }),
  );
}

function doingOf(entry: OffscreenEntry): string {
  return entry.place === undefined ? entry.doing : `${entry.place}에서 ${entry.doing}`;
}

function knownWords(entry: OffscreenEntry): string {
  return entry.known === true ? '시점 인물도 앎' : entry.known === false ? '시점 인물은 모름' : '시점 인물은 아직 모름';
}

export function tellOffscreen(beats: readonly SceneBeat[], castName: (ref: string) => string): OffscreenTelling {
  const stretches: readonly OffscreenStretch[] = listOffscreenStretches(beats);

  return {
    hasOffscreen: stretches.length > 0,
    linesAt: (index: number): string[] => [
      ...stretches
        .filter(({ first }) => first === index)
        .map(({ entry }) => `(화면 밖: ${castName(entry.who)} — ${doingOf(entry)} · ${knownWords(entry)})`),
      ...stretches
        .filter(({ entry }) => entry.known === index + 1)
        .map(({ entry }) => `(시점 인물이 여기서 알게 됨: ${castName(entry.who)} — ${entry.doing})`),
    ],
    listForCheck: (): string[] =>
      stretches.map(({ entry, first, end }) => {
        const until: string = end === undefined ? '장면 끝까지' : `«${clip(beats[end])}» 전까지`;
        const known: string =
          typeof entry.known === 'number' ? `시점 인물은 «${clip(beats[entry.known - 1])}»에서 알게 됨` : knownWords(entry);
        return `화면 밖 ${castName(entry.who)}: «${clip(beats[first])}»부터 ${until} 장면에 없음 — ${doingOf(entry)} · ${known}`;
      }),
  };
}
