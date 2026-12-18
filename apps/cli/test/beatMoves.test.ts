import { timedBeats, type WrittenBeat } from './support/timedBeats';
import { describe, expect, it } from 'vitest';

import { findMovesToCheck as findMovesIn } from '../../../packages/story-drafts/src/pipeline/beatMoves';

type MoveThresholds = Parameters<typeof findMovesIn>[1];

const findMovesToCheck = (beats: readonly WrittenBeat[] | undefined, limits: MoveThresholds): ReturnType<typeof findMovesIn> =>
  findMovesIn(beats === undefined ? undefined : timedBeats(beats), limits);

const thresholds = { minimumMinutes: 120, minimumSkippedBeats: 5 };

function beat(time: string | undefined, place: string | undefined, ...cast: string[]): WrittenBeat {
  return {
    text: '무언가 벌어진다.',
    ...(time === undefined ? {} : { time }),
    ...(place === undefined ? {} : { place }),
    ...(cast.length === 0 ? {} : { cast }),
  };
}

describe('findMovesToCheck (#329)', () => {
  it('lists a character who comes back somewhere else after a long absence', () => {
    const beats: WrittenBeat[] = [
      beat('오후 4시', '항구', 'hana', 'jun'),
      beat('오후 5시', '등대', 'hana'),
      beat('저녁 8시 반', '시장', 'hana', 'jun'),
    ];

    expect(findMovesToCheck(beats, thresholds)).toEqual([
      {
        character: 'jun',
        from: { beat: 1, place: '항구', time: '오후 4시' },
        to: { beat: 3, place: '시장', time: '저녁 8시 반' },
        skippedBeats: 1,
        minutesBetween: 270,
      },
    ]);
  });

  it('leaves out a short absence, a return to the same place and a move without an absence', () => {
    const beats: WrittenBeat[] = [
      beat('오후 4시', '항구', 'hana', 'jun', 'sora'),
      beat('오후 4시 반', '등대', 'hana'),
      beat('오후 5시', '시장', 'hana', 'jun'),
      beat('밤 10시', '항구', 'hana', 'jun', 'sora'),
    ];

    expect(findMovesToCheck(beats, thresholds)).toEqual([]);
  });

  it('counts skipped beats alone when a time cannot be read', () => {
    const away = (count: number): WrittenBeat[] => [
      beat('한참 전', '항구', 'jun'),
      ...Array.from({ length: count }, () => beat(undefined, '등대', 'hana')),
      beat('나중', '시장', 'jun'),
    ];

    expect(findMovesToCheck(away(4), thresholds)).toEqual([]);
    const [move] = findMovesToCheck(away(5), thresholds);
    expect(move).toMatchObject({ character: 'jun', skippedBeats: 5 });
    expect(move).not.toHaveProperty('minutesBetween');
  });

  it('reads a time past midnight as later, and a next day as a long absence', () => {
    const pastMidnight: WrittenBeat[] = [
      beat('밤 11시 45분', '항구', 'jun'),
      beat('새벽 1시', '등대', 'hana'),
      beat('새벽 1시 반', '시장', 'jun'),
    ];
    const nextDay: WrittenBeat[] = [
      beat('오후 4시', '항구', 'jun'),
      beat('다음 날 오후 3시', '등대', 'hana'),
      beat('오후 4시 반', '시장', 'jun'),
    ];

    expect(findMovesToCheck(pastMidnight, thresholds)).toEqual([]);
    expect(findMovesToCheck(nextDay, thresholds).map((move) => move.to.beat)).toEqual([3]);
  });

  it('measures an absence to and from midnight (#334)', () => {
    const until = (left: string, returned: string): (number | undefined)[] =>
      findMovesToCheck(
        [beat(left, '항구', 'jun'), beat(undefined, '등대', 'hana'), beat(returned, '시장', 'jun')],
        thresholds,
      ).map((move) => move.minutesBetween);

    expect(until('밤 11시 반', '밤 12시')).toEqual([]);
    expect(until('낮 12시', '밤 12시')).toEqual([720]);
    expect(until('밤 12시', '새벽 3시')).toEqual([180]);
  });

  it('does not take a beat without cast or place as an absence', () => {
    const beats: WrittenBeat[] = [
      beat('오후 4시', '항구', 'jun'),
      '비가 온다.',
      beat('오후 6시', undefined, 'jun'),
      beat('오후 7시', '등대'),
      beat('저녁 8시', '시장', 'jun'),
    ];

    expect(findMovesToCheck(beats, thresholds)).toEqual([]);
    expect(findMovesToCheck(['비가 온다.', '그친다.'], thresholds)).toEqual([]);
    expect(findMovesToCheck(undefined, thresholds)).toEqual([]);
  });

  it('leaves out a move an off-screen entry already explains (#339)', () => {
    const beats: WrittenBeat[] = [
      beat('오후 4시', '항구', 'hana', 'jun'),
      { ...beat('오후 5시', '등대', 'hana'), offscreen: [{ who: 'jun', doing: '시장에 간다', known: false, from: 'agent' }] },
      beat('저녁 8시 반', '시장', 'hana', 'jun'),
    ];
    const elsewhere: WrittenBeat[] = [
      beat('오후 4시', '항구', 'hana', 'jun'),
      { ...beat('오후 5시', '등대', 'hana'), offscreen: [{ who: 'sora', doing: '잔다', known: false, from: 'agent' }] },
      beat('저녁 8시 반', '시장', 'hana', 'jun'),
    ];

    expect(findMovesToCheck(beats, thresholds)).toEqual([]);
    expect(findMovesToCheck(elsewhere, thresholds)).toHaveLength(1);
  });
});
