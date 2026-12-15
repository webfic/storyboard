import { countCatchphrase } from '@storyboard/story-model';
import type { DraftCritiqueIssue } from '@storyboard/story-contracts';

export interface NarratorPhraseOveruse {
  readonly phrase: string;
  readonly count: number;
  readonly limit: number;
}

const quotedVoicePhrasePattern: RegExp =
  /["'“”‘’«»「」『』]([^"'“”‘’«»「」『』\n]{2,40})["'“”‘’«»「」『』]/g;
const hangulStartPattern: RegExp = /^[가-힣]/;

export function listNarratorVoicePhrases(voice: readonly string[]): string[] {
  const phrases: string[] = voice.flatMap((line) =>
    [...line.matchAll(quotedVoicePhrasePattern)].map((match) => (match[1] ?? '').trim()),
  );
  return [...new Set(phrases.filter((phrase) => phrase.length >= 2))];
}

function countNarratorPhrase(body: string, phrase: string): number {
  return hangulStartPattern.test(phrase)
    ? countCatchphrase(body, phrase)
    : body.split(phrase).length - 1;
}

export function findNarratorPhraseOveruse(input: {
  readonly body: string;
  readonly voice: readonly string[];
  readonly limit: number;
}): NarratorPhraseOveruse[] {
  return listNarratorVoicePhrases(input.voice).flatMap((phrase): NarratorPhraseOveruse[] => {
    const count: number = countNarratorPhrase(input.body, phrase);
    return count > input.limit ? [{ phrase, count, limit: input.limit }] : [];
  });
}

export function describeNarratorPhraseOveruse(overuse: NarratorPhraseOveruse): string {
  return `서술자 목소리의 문구 "${overuse.phrase}"가 씬에 ${overuse.count}회 나옵니다 (씬 상한 ${overuse.limit}회)`;
}

export function toNarratorPhraseIssue(overuse: NarratorPhraseOveruse): DraftCritiqueIssue {
  return {
    category: 'repetition',
    severity: 'high',
    excerpt: overuse.phrase,
    comment: `${describeNarratorPhraseOveruse(overuse)}. 서술자 목소리가 요구한 자리에만 남기고, 나머지 자리에서는 이 문구를 빼고 문장을 자연스럽게 이어라.`,
  };
}
