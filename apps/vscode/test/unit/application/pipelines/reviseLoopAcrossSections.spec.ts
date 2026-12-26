import { describe, expect, it, vi, type Mock } from 'vitest';

import {
  AiProviderError,
  type ContinuityIssueLike,
  type DraftCritiqueIssue,
  type ParagraphRewrite,
} from '@storyboard/story-contracts';
import { describeReviseRound, ReviseLoop, type ReviseLoopResult } from '@storyboard/story-drafts';
import type { SectionRevisionJudgement } from '../../../../../../packages/story-drafts/src/pipeline/reviseLoop';

const stairs: string = '엘리아가 계단을 올랐다.\n\n등대가 고래처럼 울었다.';
const lamp: string = '지훈이 등불을 닦았다.\n\n“바람이 세네.”';
const harbour: string = '항구에는 안개가 찼다.\n\n배가 고래처럼 울었다.';
const body: string = [stairs, lamp, harbour].join('\n---\n\n');

const repeated: DraftCritiqueIssue = {
  category: 'repetition',
  severity: 'high',
  excerpt: '고래처럼',
  comment: '한 곳만 남기고 다른 말로 바꿔라. 예: 낮게',
};
const lampVoice: DraftCritiqueIssue = {
  category: 'voice',
  severity: 'high',
  excerpt: '바람이 세네',
  comment: '말투가 어긋난다',
};

interface RevisionRequest {
  readonly numberedParagraphs: string;
  readonly instructions: readonly string[];
  readonly isGathered?: boolean;
}

interface LoopRun {
  readonly result: ReviseLoopResult;
  readonly reviseDraftParagraphs: Mock;
  readonly reviseDraft: Mock;
  readonly judgements: readonly SectionRevisionJudgement[];
}

interface LoopSetup {
  readonly critiques: readonly (readonly DraftCritiqueIssue[])[];
  readonly contradictions?: readonly (readonly ContinuityIssueLike[])[];
  readonly answer: (request: RevisionRequest) => Promise<ParagraphRewrite[] | undefined>;
  readonly maxIterations?: number;
  readonly coinedAddressTerms?: readonly string[];
}

function answerInTurn<Answer>(answers: readonly (readonly Answer[])[]): Mock {
  const check: Mock = vi.fn().mockResolvedValue([]);
  answers.forEach((answer) => check.mockResolvedValueOnce(answer));
  return check;
}

async function runLoop(setup: LoopSetup): Promise<LoopRun> {
  const reviseDraftParagraphs: Mock = vi.fn(setup.answer);
  const reviseDraft: Mock = vi.fn(async (input: { body: string }) => ({ text: input.body, isTruncated: false }));
  const judgements: SectionRevisionJudgement[] = [];
  const result: ReviseLoopResult = await new ReviseLoop({
    aiService: {
      checkContinuity: vi.fn().mockResolvedValue([]),
      checkConsistency: answerInTurn(setup.contradictions ?? []),
      critiqueDraft: answerInTurn(setup.critiques),
      reviseDraftParagraphs,
      reviseDraft,
    } as never,
    registry: { getTaskProvider: () => 'mock' } as never,
    attribution: { primary: { kind: 'scene', id: '01' } },
    loopContext: {
      format: 'novel',
      intent: '',
      beats: ['등대에 오른다', '등불을 닦는다', '항구를 본다'],
      factLines: [],
      castProfileLines: [],
      characterNames: [],
      characterCards: [],
      styleConstraints: [],
      qualityCriteria: [],
      styleDirective: undefined,
      characters: [],
      coinedAddressTerms: setup.coinedAddressTerms ?? [],
    } as never,
    body,
    maxIterations: setup.maxIterations ?? 1,
    reviseScoreThreshold: 0,
    maxCompressionPercent: 50,
    onSectionJudged: (judgement) => void judgements.push(judgement),
  }).run();

  return { result, reviseDraftParagraphs, reviseDraft, judgements };
}

describe('ReviseLoop and a repetition in several sections (#384)', () => {
  it('fixes it in one call that sees every place, and calls no section that has nothing else', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated]],
      answer: async () => [{ paragraph: 4, text: '배가 낮게 울었다.' }],
    });

    expect(run.reviseDraftParagraphs).toHaveBeenCalledTimes(1);
    expect(run.reviseDraftParagraphs.mock.calls[0]?.[0]).toMatchObject({
      numberedParagraphs:
        '[1] 엘리아가 계단을 올랐다.\n\n[2] 등대가 고래처럼 울었다.\n\n(중략)\n\n[3] 항구에는 안개가 찼다.\n\n[4] 배가 고래처럼 울었다.',
      paragraphCount: 4,
      isGathered: true,
      instructions: ['반복 ("고래처럼"): 한 곳만 남기고 다른 말로 바꿔라. 예: 낮게'],
    });
    expect(run.reviseDraftParagraphs.mock.calls[0]?.[1]).toMatchObject({ traceTag: { attempt: 1 } });
    expect(run.result.body).toBe(body.replace('배가 고래처럼 울었다.', '배가 낮게 울었다.'));
    expect(run.result.passed).toBe(true);
    expect(run.result.rounds[0]?.rewrite).toEqual({
      plannedSections: [0, 2],
      acceptedSections: [2],
      rejectedSections: [],
    });
    expect(run.judgements).toEqual([
      { round: 1, section: 2, originalText: harbour, candidateText: harbour.replace('고래처럼', '낮게') },
    ]);
  });

  it('gives the sections their own findings afterwards, on the text it has just changed', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated, { ...lampVoice, excerpt: '항구에는 안개가' }]],
      answer: async (request) =>
        request.isGathered === true
          ? [{ paragraph: 4, text: '배가 낮게 울었다.' }]
          : [{ paragraph: 1, text: '항구에는 짙은 안개가 찼다.' }],
    });

    expect(run.reviseDraftParagraphs).toHaveBeenCalledTimes(2);
    const sectionRequest = run.reviseDraftParagraphs.mock.calls[1]?.[0] as RevisionRequest;
    expect(sectionRequest.numberedParagraphs).toBe('[1] 항구에는 안개가 찼다.\n\n[2] 배가 낮게 울었다.');
    expect(sectionRequest.instructions.join('\n')).not.toContain('한 곳만 남기고');
    expect(sectionRequest.instructions).toContain('"항구에는 안개가" — 말투가 어긋난다');
    expect(run.result.body).toBe([stairs, lamp, '항구에는 짙은 안개가 찼다.\n\n배가 낮게 울었다.'].join('\n---\n\n'));
    expect(run.result.rounds[0]?.rewrite?.acceptedSections).toEqual([2]);
  });

  it.each([
    ['cannot be read', async (): Promise<undefined> => undefined],
    [
      'is lost at the output limit',
      async (): Promise<undefined> => {
        throw new AiProviderError('output-limit', 'claude', '출력 한도');
      },
    ],
  ])('sends the finding to each section, as before, when the answer %s', async (_, answerGathered) => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated]],
      answer: async (request) => (request.isGathered === true ? await answerGathered() : []),
    });

    const requests = run.reviseDraftParagraphs.mock.calls.map((call) => call[0] as RevisionRequest);
    expect(requests.map((request) => request.isGathered)).toEqual([true, undefined, undefined]);
    expect(requests[1]?.instructions.join('\n')).toContain('한 곳만 남기고');
    expect(run.result.failure).toBeUndefined();
  });

  it('stops the round without calling a section when the provider fails', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated, lampVoice]],
      answer: async () => {
        throw new AiProviderError('cli-timeout', 'claude', '시간 초과');
      },
    });

    expect(run.reviseDraftParagraphs).toHaveBeenCalledTimes(1);
    expect(run.result.failure).toMatchObject({ stage: 'revise', kind: 'timeout' });
    expect(run.result.body).toBe(body);
  });

  it('judges each section by itself and keeps the text of the one that breaks a rule', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated]],
      answer: async () => [
        { paragraph: 2, text: '등대가 길게 울었ㅆ다.' },
        { paragraph: 4, text: '배가 낮게 울었다.' },
      ],
    });

    expect(run.result.body).toBe(body.replace('배가 고래처럼 울었다.', '배가 낮게 울었다.'));
    expect(run.result.rounds[0]?.rewrite?.rejectedSections).toEqual([
      expect.objectContaining({ section: 0, reason: 'broken-hangul' }),
    ]);
  });
});

describe('ReviseLoop and a contradiction its last rewrite wrote (#384)', () => {
  const lowRepetition: DraftCritiqueIssue = { ...repeated, severity: 'low' };
  const contradiction: ContinuityIssueLike = {
    original: '배가 처음으로 울었다',
    reason: '앞에서 이미 울었다',
    severity: 'high',
  };
  const answerHarbour = async (request: RevisionRequest): Promise<ParagraphRewrite[]> =>
    request.isGathered === true
      ? [{ paragraph: 4, text: '배가 처음으로 울었다.' }]
      : [{ paragraph: 2, text: '“바람이 거세요.”' }];

  it('puts the paragraph back, passes and says so in the round', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[lowRepetition, lampVoice], [lowRepetition]],
      contradictions: [[], [contradiction]],
      answer: answerHarbour,
    });

    expect(run.result.body).toBe(body.replace('“바람이 세네.”', '“바람이 거세요.”'));
    expect(run.result.passed).toBe(true);
    expect(run.result.remainingBlocking).toBe(0);
    expect(run.reviseDraftParagraphs).toHaveBeenCalledTimes(2);

    const lastRound = run.result.rounds.at(-1);
    expect(lastRound).toMatchObject({ round: 2, blocking: 1, passed: true, restoredSections: [2] });
    expect(lastRound === undefined ? '' : describeReviseRound(lastRound)).toBe(
      '검사 2: 연속성 0건(높음 0) · 내부 모순 1건(높음 1) · 비평 1건 · 차단 1 → 새 모순이 생긴 문단을 고치기 전으로 되돌림: 3구간 → 통과',
    );
    expect(run.judgements.at(-1)).toEqual({
      round: 2,
      section: 2,
      originalText: '배가 고래처럼 울었다.',
      candidateText: '배가 처음으로 울었다.',
      rejectionReason: 'new-contradiction',
    });
  });

  it('leaves it to the next rewrite while one is left', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[lowRepetition, lampVoice]],
      contradictions: [[], [contradiction]],
      maxIterations: 2,
      answer: async (request) =>
        request.numberedParagraphs.includes('처음으로')
          ? [{ paragraph: 2, text: '배가 다시 울었다.' }]
          : await answerHarbour(request),
    });

    expect(run.result.body).toContain('배가 다시 울었다.');
    expect(run.result.rounds.every((round) => round.restoredSections === undefined)).toBe(true);
  });

  it('keeps the rewrite and the finding when the paragraph was rewritten for a blocking finding', async () => {
    const run: LoopRun = await runLoop({
      critiques: [[repeated]],
      contradictions: [[], [contradiction]],
      answer: answerHarbour,
    });

    expect(run.result.body).toContain('배가 처음으로 울었다.');
    expect(run.result.passed).toBe(false);
    expect(run.result.remainingBlocking).toBe(1);
    expect(run.result.rounds.at(-1)?.restoredSections).toBeUndefined();
  });
});
