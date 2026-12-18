import { aiGenerateResponseWithUsage } from '#ai/rules/cost';
import {
  type AiGenerateRequest,
  type AiGenerateResponse,
  type AiProvider,
  type AiProviderId,
  type AiTaskName,
  type AiUsage,
  getProviderDisplayName,
} from '@storyboard/story-contracts';
import { registerProviderFactory } from '#ai/providers/providerFactory';

const mockCatalogModelId: string = 'mock-default';


interface MockLineRewrite {
  readonly n: number;
  readonly text: string;
}

export class MockAiProvider implements AiProvider {
  public readonly id: AiProviderId = 'mock';
  public readonly displayName: string = getProviderDisplayName('mock');

  public async checkConnection(): Promise<boolean> {
    return true;
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const userPrompt: string = request.messages
      .filter((message) => message.role === 'user')
      .map((message) => message.content.trim())
      .filter((content) => content.length > 0)
      .join('\n\n');

    const text: string = createMockResponse(request.taskName, userPrompt);
    const usage: AiUsage = syntheticUsageFromMessages(request, text);
    return aiGenerateResponseWithUsage({
      providerId: this.id,
      model: mockCatalogModelId,
      text,
      usage,
    });
  }
}

function syntheticUsageFromMessages(request: AiGenerateRequest, responseText: string): AiUsage {
  const promptChars: number = request.messages.map((message) => message.content).join('').length;

  return {
    inputTokens: Math.floor(promptChars / 4),
    outputTokens: Math.floor(responseText.length / 4),
  };
}

type MockResponseBuilder = (promptSummary: string) => string;

function createMockStoryCompletion(): string {
  return JSON.stringify({
    scenes: [
      {
        slug: 'the-last-recall',
        title: '마지막 기억의 행방',
        characterIds: [],
        body: '[목적]\n기억세공소의 중심 갈등을 선택으로 매듭짓는다.\n\n[결말]\n주인공은 잃어버린 기억을 돌려주고, 대가를 감당하며 다음 이야기를 위한 작은 여지를 남긴다.',
        resolvedThreads: ['중심 갈등'],
        openThreads: ['새로운 의뢰'],
      },
    ],
    centralQuestion: '무엇을 기억으로 남길 것인가?',
    climaxChoice: '기억을 소유하지 않고 돌려준다.',
  });
}

function createMockChapterPlan(): string {
  return JSON.stringify({
    acts: [
      {
        title: '1막',
        chapters: [
          {
            title: '1장',
            scenes: [
              {
                id: 'sc-1-1',
                title: '첫 만남',
                purpose: '두 사람이 만난다',
                characters: ['hana'],
              },
              {
                id: 'sc-1-2',
                title: '엇갈림',
                purpose: '오해가 생긴다',
                characters: ['hana', 'jun'],
              },
            ],
          },
        ],
      },
    ],
  });
}

function createMockOutlineCharacters(): string {
  return JSON.stringify({
    characters: [
      { id: 'hana', name: '하나', role: 'main', description: ['모의 주인공'] },
      { id: 'jun', name: '준', role: 'supporting', description: ['모의 조연'] },
    ],
  });
}

function extractMockValueIds(prompt: string): string[] {
  const block: string = prompt.split('[값]')[1]?.split(/\n\n|\n[a-z0-9-]+: /)[0] ?? '';

  return block
    .split('\n')
    .map((line) => /^- ([a-z0-9-]+):/.exec(line.trim())?.[1])
    .filter((id): id is string => id !== undefined);
}

function isMockNarratorPrompt(prompt: string): boolean {
  return prompt.startsWith('[서술자]');
}

function isMockBackgroundPrompt(prompt: string): boolean {
  return prompt.includes('[카드 종류]\n배경') || prompt.startsWith('[장소]');
}

function isMockAxisScenesPrompt(prompt: string): boolean {
  return prompt.startsWith('[축 범위]');
}

function createMockAxisScenes(prompt: string): string {
  const axisIds: string[] = (prompt.split('[축]')[1]?.split('\n\n')[0] ?? '')
    .split('\n')
    .map((line) => /^- ([a-z0-9-]+):/.exec(line.trim())?.[1])
    .filter((id): id is string => id !== undefined);
  const stems: string[] = [...prompt.matchAll(/^\[장면\] (\S+)$/gm)].map((match) => match[1] ?? '');

  return JSON.stringify({ scenes: stems.map((stem) => ({ stem, axisIds })) });
}

function createMockInterviewAxes(prompt: string): string {
  if (isMockAxisScenesPrompt(prompt)) {
    return createMockAxisScenes(prompt);
  }

  const axes: readonly { id: string; label: string; values: { id: string; label: string }[] }[] =
    isMockBackgroundPrompt(prompt)
      ? [
          {
            id: 'exits',
            label: '드나드는 길',
            values: [
              { id: 'single-door', label: '정문 하나' },
              { id: 'back-door', label: '뒷문 있음' },
              { id: 'window', label: '창으로 드나듦' },
            ],
          },
          {
            id: 'watchers',
            label: '늘 있는 사람',
            values: [
              { id: 'owner', label: '주인이 지킨다' },
              { id: 'nobody', label: '아무도 없다' },
              { id: 'crowd', label: '손님이 붐빈다' },
            ],
          },
        ]
      : [
          {
            id: 'pressure-defense',
            label: '압박 아래 방어',
            values: [
              { id: 'counter', label: '역공' },
              { id: 'withhold', label: '침묵' },
              { id: 'deflect', label: '비탈' },
            ],
          },
          {
            id: 'affection',
            label: '호감 표출',
            values: [
              { id: 'direct', label: '직접' },
              { id: 'indirect', label: '우회' },
              { id: 'deny', label: '부정' },
            ],
          },
        ];

  return JSON.stringify({ axes });
}

function createMockInterviewQuestion(prompt: string): string {
  if (isMockNarratorPrompt(prompt)) {
    return JSON.stringify({
      question: '[Mock AI] 이 순간을 어떻게 서술하는가?',
      options: [
        { text: '[Mock AI] 한 걸음 물러서 담담하게 적는다' },
        { text: '[Mock AI] 인물의 숨결에 바짝 붙어 짧게 끊는다' },
        { text: '[Mock AI] 감정은 감추고 사물만 비춘다' },
      ],
    });
  }

  const valueIds: string[] = extractMockValueIds(prompt);
  const axisId: string = /^([a-z0-9-]+): /m.exec(prompt.split('[열린 축]')[1] ?? '')?.[1] ?? '';

  return JSON.stringify({
    axisId,
    question: '[Mock AI] 이 상황에서 어떻게 하는가?',
    options: valueIds.slice(0, 3).map((valueId) => ({ valueId, text: `[Mock AI] ${valueId} 반응` })),
  });
}

function createMockInterviewUpdate(prompt: string): string {
  const [firstValueId] = extractMockValueIds(prompt);

  return JSON.stringify({
    summary: '[Mock AI] 몰릴 때 먼저 참고, 밀리면 되묻는 쪽으로 기울인다.',
    ...(firstValueId === undefined ? {} : { classification: { valueId: firstValueId } }),
  });
}

function createMockInterviewDistill(prompt: string): string {
  if (isMockNarratorPrompt(prompt)) {
    return JSON.stringify({ voice: ['[Mock AI] 감정을 말하지 않고 사물로 비춘다'] });
  }

  const covered: { value: string; line: string }[] = (prompt.split('[표]\n')[1]?.split('\n\n')[0] ?? '')
    .split('\n')
    .map((line) => /^- (.+?) ×\d+$/.exec(line.trim())?.[1])
    .filter((value): value is string => value !== undefined)
    .map((value) => ({ value, line: '[Mock AI]' }));

  return JSON.stringify(
    isMockBackgroundPrompt(prompt)
      ? { layout: ['[Mock AI] 출입구는 정문 하나다'], rules: ['[Mock AI] 밤에는 주인이 카운터를 지킨다'], covered }
      : { traits: ['[Mock AI] 몰릴 때 먼저 참고, 밀리면 되묻는 쪽으로 기울인다'], voice: [], relationSpeech: [], covered },
  );
}

function createMockInterviewRelationSpeech(prompt: string): string {
  const target: string = /^\[상대\]\n(.+?) \(/m.exec(prompt)?.[1] ?? '상대';

  return JSON.stringify({
    question: `[Mock AI] ${target}를 무엇이라 부르는가?`,
    options: [
      { text: `[Mock AI] '${target}'라 부르고 반말` },
      { text: `[Mock AI] 이름 뒤에 씨를 붙여 존댓말` },
      { text: `[Mock AI] 별칭으로만 부르고 반말` },
    ],
  });
}

const mockResponseBuilders: Readonly<Partial<Record<AiTaskName, MockResponseBuilder>>> = {
  interviewAxes: createMockInterviewAxes,
  interviewRelationSpeech: createMockInterviewRelationSpeech,
  interviewQuestion: createMockInterviewQuestion,
  interviewUpdate: createMockInterviewUpdate,
  interviewDistill: createMockInterviewDistill,
  interviewCardAnswers: (): string => JSON.stringify({ answers: [] }),
  sceneDraft: (promptSummary: string): string =>
    ['[Mock AI: sceneDraft]', extractDraftInput(promptSummary)].join('\n'),
  sceneSkeleton: createMockSceneSkeleton,
  sceneDialoguePolish: createMockDialoguePolish,
  sceneBeatActor: createMockBeatProposal,
  sceneBeatArbiter: createMockBeatPassage,
  sceneBeatJudge: createMockBeatVerdict,
  traitsExtraction: (): string =>
    ['- 상황을 관찰하고 차분하게 반응함', '- 대화 속에서 감정을 분명하게 드러냄'].join('\n'),
  grammarCheck: createMockGrammarIssues,
  sceneProofread: (): string => '[]',
  continuityCheck: (): string => '[]',
  draftConsistency: (): string => '[]',
  skeletonFacts: (): string => '[]',
  beatLocation: (promptSummary: string): string => mockBeatParagraphs(promptSummary),
  cardFactExtraction: (): string =>
    JSON.stringify({ attributes: [], relations: [], arc: { summary: '' } }),
  backgroundFactConflicts: (): string => JSON.stringify({ conflicts: [] }),
  backgroundFactExtraction: (): string =>
    JSON.stringify({
      description: [],
      senses: [],
      time: '',
      weather: '',
      characterNames: [],
    }),
  cardRecommendation: (): string => '[]',
  storyCompletion: createMockStoryCompletion,
  storyCardBuild: (): string => JSON.stringify({ entities: [] }),
  noteExtraction: (): string =>
    JSON.stringify({ notes: [], entities: [], scenes: [], premise: [] }),
  noteSynthesis: (): string => JSON.stringify({ setting: {}, synopsis: {} }),
  noteCardConsolidation: (): string => JSON.stringify({ cards: [] }),
  sceneBeats: (): string => JSON.stringify(['모의 비트 하나', '모의 비트 둘', '모의 비트 셋']),
  sceneOffscreen: createMockSceneOffscreen,
  chronologyProposal: createMockChronologyProposal,
  storyStateUpdate: createMockStoryStateUpdate,
  outlineSynopsis: (): string =>
    JSON.stringify({
      logline: '모의 로그라인',
      mainConflicts: ['모의 갈등'],
      ending: '모의 결말',
    }),
  chapterPlan: createMockChapterPlan,
  outlineCharacters: createMockOutlineCharacters,
  inlineCompletion: createMockInlineCompletion,
  draftExpansion: createMockDraftExpansion,
};

function createMockChronologyProposal(prompt: string): string {
  const unplaced: readonly RegExpMatchArray[] = [...prompt.matchAll(/^- (\d{3})-(\S+) .*· 연대기: 놓이지 않음$/gm)];
  const character: string | undefined = /^\[인물\]\n- ([a-z0-9-]+):/m.exec(prompt)?.[1];
  const hasDayOne: boolean = /^1일째: /m.test(prompt);

  return JSON.stringify({
    dayOne: hasDayOne ? null : { text: '모의 첫날', source: '작품', why: '모의 근거' },
    scenes: unplaced.map((match) => ({
      scene: `${match[1] ?? ''}-${match[2] ?? ''}`,
      when: `${Number(match[1])}일째`,
      past: false,
      source: `씬 ${match[1] ?? ''}`,
      why: '모의 근거',
    })),
    events:
      character === undefined
        ? []
        : [{ id: 'mock-errand', when: '1일째 저녁', what: '모의 볼일을 본다', who: [character], source: `인물 ${character}`, why: '모의 근거' }],
  });
}

function blockLines(prompt: string, title: string): string[] {
  const start: number = prompt.indexOf(`[${title}]\n`);
  if (start === -1) {
    return [];
  }
  const rest: string = prompt.slice(start + title.length + 3);
  const end: number = rest.search(/\n\n|\n\[/);
  return (end === -1 ? rest : rest.slice(0, end)).split('\n').map((line) => line.replace(/^- /, '').trim()).filter((line) => line.length > 0);
}

function createMockStoryStateUpdate(prompt: string): string {
  if (!/^\[비트\]$/m.test(prompt)) {
    return `[Mock AI: storyStateUpdate] ${prompt}`;
  }

  const taken: ReadonlySet<string> = new Set(blockLines(prompt, '이미 받은 것'));
  const secret: string | undefined = blockLines(prompt, '밝히지 않은 일')[0];
  const originOf = (text: string, origin: string): string => (taken.has(text) ? 'taken' : origin);
  const item = (text: string, origin: string, at: number): object => ({ text, from: originOf(text, origin), at });

  return JSON.stringify({
    facts: [item('모의 사실: 비트에 적힌 일이 일어났다', 'beat 1', 1), { ...item('모의 사실: 초고가 정한 신상', 'new', 2), when: '1일째 밤' }],
    relations: [item('모의 관계: 서로 존댓말을 쓴다', 'new', 2)],
    revealed: secret === undefined ? [] : [item(secret, 'secret', 3)],
    motifs: [item('모의 소품: 낡은 등불', 'new', 1), item('모의 소품: 젖은 장화', 'new', 3)],
  });
}

function createMockSceneOffscreen(prompt: string): string {
  const gaps: readonly RegExpMatchArray[] = [...prompt.matchAll(/^- (.+?): 비트 (\d+)부터/gm)];

  return JSON.stringify(
    gaps.map((gap) => ({ who: gap[1] ?? '', beat: Number(gap[2]), doing: '모의 볼일을 본다', known: false })),
  );
}

function createMockResponse(taskName: AiTaskName, userPrompt: string): string {
  const promptSummary: string = userPrompt.length > 0 ? userPrompt : '입력된 프롬프트가 없습니다.';
  const buildResponse: MockResponseBuilder | undefined = mockResponseBuilders[taskName];

  return buildResponse === undefined
    ? `[Mock AI: ${taskName}] ${promptSummary}`
    : buildResponse(promptSummary);
}

function createMockSceneSkeleton(prompt: string): string {
  return [
    `[Mock AI: sceneSkeleton] ${prompt}`,
    '“모의 대사 하나입니다.” “모의 대사 둘입니다.”',
  ].join('\n\n');
}

function createMockDialoguePolish(prompt: string): string {
  const self: string | undefined = /^\[이 인물\]\n(.+)$/m.exec(prompt)?.[1]?.trim();
  if (self === undefined) {
    return '[]';
  }

  const others: string[] = (/^\[다른 등장 인물\]\n((?:- .+\n?)+)/m.exec(prompt)?.[1] ?? '')
    .split('\n')
    .map((line) => line.replace(/^- /, '').split(':')[0]?.trim() ?? '')
    .filter((name) => name.length > 0);
  const cast: string[] = [self, ...others].sort();
  const position: number = cast.indexOf(self);
  const rewrites: MockLineRewrite[] = [...prompt.matchAll(/⟨(\d+)⟩“([^”\n]*)”/g)].flatMap((match) => {
    const index: number = Number(match[1]);
    return (index - 1) % cast.length === position
      ? [{ n: index, text: `다듬은 ${match[2] ?? ''}` }]
      : [];
  });

  return JSON.stringify(rewrites);
}

function createMockBeatProposal(prompt: string): string {
  const name: string = /^\[인물\] (.+)$/m.exec(prompt)?.[1]?.trim() ?? '인물';

  return JSON.stringify({
    inner: `${name}의 모의 속마음입니다.`,
    options: [
      { strategy: '밀어붙이기', action: `${name}이(가) 한 발 다가선다.`, lines: ['모의 대사 하나입니다.'] },
      { strategy: '물러서기', action: `${name}이(가) 시선을 피한다.`, lines: ['모의 대사 둘입니다.'] },
    ],
  });
}

function createMockBeatPassage(prompt: string): string {
  const directive: RegExpExecArray | null = /^\[감독 지시 — 대목 (\d+)\]\n(.+)$/m.exec(prompt);
  const names: (string | undefined)[] = [...prompt.matchAll(/^\[배우 제안 — (.+)\]$/gm)].map((match) => match[1]?.trim());

  return [
    `[선택: ${names.map((name) => `${name}=1`).join(', ')}]`,
    `[Mock AI: sceneBeatArbiter] ${directive?.[2] ?? prompt}`,
    '“모의 대사 하나입니다.”',
  ].join('\n');
}

function createMockBeatVerdict(prompt: string): string {
  const names: string[] = (/^인물 이름: (.+)$/m.exec(prompt)?.[1] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);

  return JSON.stringify({
    scores: names.map((name) => ({ name, score: 5, reason: '모의 채점', avoid: '' })),
    beatCovered: true,
    beatMissing: '',
    earlyMaterial: '',
    repeats: '',
  });
}

function extractDraftInput(prompt: string): string {
  const lastBlankLineIndex: number = prompt.lastIndexOf('\n\n');
  const input: string = lastBlankLineIndex === -1 ? prompt : prompt.slice(lastBlankLineIndex + 2);

  return input.trim() || prompt;
}

function createMockGrammarIssues(prompt: string): string {
  const subject: string = extractLastContentLine(prompt, '문장을 확인해주세요.');

  return JSON.stringify([
    {
      start: 0,
      end: Math.min(3, subject.length),
      original: subject.slice(0, Math.min(3, subject.length)),
      suggestion: '교정',
      reason: '모의 문법 검사 결과입니다.',
    },
  ]);
}

function createMockInlineCompletion(prompt: string): string {
  const seed: string = extractLastContentLine(prompt, '그는 잠시 숨을 고르고');
  return `${seed} 다음 말을 조심스럽게 이어 갔다.`;
}

function createMockDraftExpansion(prompt: string): string {
  const selection: string = extractLastContentLine(prompt, '그는 문을 열었다.');
  return `${selection}\n\n주변 공기는 묵직했고, 발걸음이 멈출 때마다 긴장이 더 선명해졌다.`;
}

function extractLastContentLine(prompt: string, fallback: string): string {
  const line: string | undefined = prompt
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .at(-1);

  return line ?? fallback;
}

registerProviderFactory('mock', () => new MockAiProvider());

function mockBeatParagraphs(prompt: string): string {
  const beatCount: number = (prompt.match(/^\d+\. /gm) ?? []).length;
  const paragraphCount: number = (prompt.match(/^\[\d+\] /gm) ?? []).length;

  return JSON.stringify(
    Array.from({ length: beatCount }, (_, index) => ({
      index: index + 1,
      paragraph: Math.min(index + 1, paragraphCount),
    })),
  );
}
