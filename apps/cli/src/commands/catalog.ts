import {
  bibleSubjectKinds,
  compositionKinds,
  compositionPresetDefaults,
  narrativeTenses,
  narratorKnowledges,
  narratorPersons,
  pointOfViews,
  type BibleSubjectKind,
} from '@storyboard/story-format';

export type CommandGroup =
  | '시작하기'
  | '기획'
  | '씬'
  | '초안'
  | '카드'
  | '노트'
  | '원고';

export type GlobalFlagName =
  | 'workspace'
  | 'provider'
  | 'model'
  | 'json'
  | 'quiet'
  | 'verbose'
  | 'no-color'
  | 'help'
  | 'version';

export const globalFlagNames: readonly GlobalFlagName[] = [
  'workspace',
  'provider',
  'model',
  'json',
  'quiet',
  'verbose',
  'no-color',
  'help',
  'version',
];

export const sharedFlagNames: readonly GlobalFlagName[] = ['workspace', 'json', 'quiet', 'verbose'];

export type CompletionShell = 'zsh' | 'bash' | 'fish';

export const completionShells: readonly CompletionShell[] = ['zsh', 'bash', 'fish'];

export type InitLanguage = 'ko' | 'en' | 'ja';

export const initLanguages: readonly InitLanguage[] = ['ko', 'en', 'ja'];

export const cardCategories: readonly BibleSubjectKind[] = bibleSubjectKinds;

export type CardKind = BibleSubjectKind | 'narrator';

export const cardKinds: readonly CardKind[] = [...bibleSubjectKinds, 'narrator'];

export { draftCheckKinds, type DraftCheckKind } from '@storyboard/story-app';

export { sceneBeatFields, type SceneBeatField } from '@storyboard/story-app';

export type NoteSource = 'notion';

export const noteSources: readonly NoteSource[] = ['notion'];

export type SceneUnsetField = 'target-words' | 'anchors';

export const sceneUnsetFields: readonly SceneUnsetField[] = ['target-words', 'anchors'];

export const defaultNoteSource: NoteSource = 'notion';

export type ProviderKey = 'model' | 'baseUrl' | 'contextTokens' | 'callsTogether';

export const providerKeys: readonly ProviderKey[] = [
  'model',
  'baseUrl',
  'contextTokens',
  'callsTogether',
];

export const commandGroups: readonly CommandGroup[] = [
  '시작하기',
  '기획',
  '씬',
  '초안',
  '카드',
  '노트',
  '원고',
];

export const commandGroupIds: Readonly<Record<CommandGroup, string>> = {
  시작하기: 'start',
  기획: 'plan',
  씬: 'scene',
  초안: 'draft',
  카드: 'card',
  노트: 'notes',
  원고: 'manuscript',
};

export function findCommandGroup(topic: string): CommandGroup | undefined {
  const needle: string = topic.trim().toLowerCase();
  return commandGroups.find((group) => group === needle || commandGroupIds[group] === needle);
}

export interface CommandSpec {
  readonly verb: string;
  readonly group: CommandGroup;
  readonly usage: string;
  readonly summary: string;
  readonly flags?: readonly string[];
  readonly examples?: readonly string[];
  readonly needsWorkspace?: false;
  readonly opensAnyFormat?: true;
  readonly writesWorkspace?: true;
  readonly readsOnlyWithFlags?: readonly string[];
  readonly rewritesDraft?: true;
}

export interface FlagSpec {
  readonly name: string;
  readonly valueLabel?: string;
  readonly summary: string;
}

export const flagCatalog: readonly FlagSpec[] = [
  { name: 'workspace', valueLabel: '<path>', summary: '대상 워크스페이스 (기본: 현재 디렉터리)' },
  {
    name: 'global',
    summary: '설정을 이 작품이 아니라 모든 작품(~/.storyboard/config.json)에 저장',
  },
  {
    name: 'provider',
    valueLabel: '<id>',
    summary: '이번 실행에만 쓸 프로바이더 (claude, openai, google …)',
  },
  { name: 'model', valueLabel: '<name>', summary: '그 프로바이더의 모델' },
  { name: 'yes', summary: '견적·계획을 묻지 않고 바로 진행합니다 (notes absorb, project upgrade)' },
  {
    name: 'from-notes',
    valueLabel: '<path|url>',
    summary:
      'init: 만든 워크스페이스에 노트를 흡수합니다 (Obsidian 폴더·노트, Notion 주소, Notion 내보내기 zip)',
  },
  { name: 'revise-iterations', valueLabel: '<n>', summary: '검수-재작성 반복 상한 (1-5)' },
  {
    name: 'params',
    valueLabel: '<file>',
    summary:
      '이번 실행에만 쓸 값을 JSON 파일로 줍니다: 설정 키, generation.* 손잡이, prompt.<이름>.temperature|maxTokens (어떤 파일에도 저장하지 않음)',
  },
  { name: 'no-revise', summary: '생성 뒤 검수-재작성을 건너뜁니다' },
  {
    name: 'all',
    summary:
      'draft generate: 초안이 없거나 입력이 바뀐 씬을 모두 / scene plot: 비트 없는 씬을 모두 / chronology take|drop: 남은 제안을 모두 / help: 전체 명령',
  },
  {
    name: 'force',
    summary:
      '이미 있는 결과를 덮어씁니다 (draft generate, scene plot, scene seed, outline generate) · draft generate --all: 입력이 같은 씬까지 모든 씬을 다시 · card remove: 가리키는 곳을 함께 정리하고 지웁니다',
  },
  { name: 'out', valueLabel: '<path>', summary: 'manuscript export 의 출력 파일' },
  { name: 'lines', valueLabel: '<a-b>', summary: '대상 줄 범위 (없으면 본문 전체)' },
  { name: 'instruction', valueLabel: '<text>', summary: 'draft augment/edit 에 줄 지시' },
  { name: 'name', valueLabel: '<text>', summary: 'card create 가 쓸 이름 (없으면 스튜디오가 설명에서 채움), scene create 와 chronology scene 의 slug' },
  { name: 'id', valueLabel: '<slug>', summary: 'card create 의 slug (기본: 이름에서 유도)' },
  { name: 'to', valueLabel: '<id>', summary: 'card rename 의 새 id, scene rename 의 새 stem' },
  { name: 'after', valueLabel: '<씬>', summary: 'scene create/move, chronology scene: 이 씬 바로 뒤에 둡니다 (번호-slug, 번호, slug)' },
  { name: 'title', valueLabel: '<name>', summary: 'init 이 만들 작품 이름' },
  {
    name: 'repair',
    summary:
      'init: 이미 있는 워크스페이스의 디렉터리·.gitignore·git 저장소만 보수합니다 (계약은 그대로)',
  },
  {
    name: 'language',
    valueLabel: '<code>',
    summary: `init 의 언어 (기본 ${initLanguages[0]})`,
  },
  {
    name: 'from',
    valueLabel: '<path>',
    summary: '작품 계약을 읽어올 JSON (project.json 도 그대로 받습니다)',
  },
  { name: 'genre', valueLabel: '<text>', summary: '작품 계약: 장르' },
  { name: 'audience', valueLabel: '<text>', summary: '작품 계약: 독자층' },
  {
    name: 'pov',
    valueLabel: '<value>',
    summary: `작품 계약: 시점 (${pointOfViews.join(', ')})`,
  },
  {
    name: 'composition',
    valueLabel: '<kind>',
    summary: `작품 계약: 구성 (${compositionKinds.join(', ')})`,
  },
  {
    name: 'episodes',
    valueLabel: '<n>',
    summary: `옴니버스 구성이 만들 편 수 (기본 ${compositionPresetDefaults.omnibusEpisodeCount})`,
  },
  {
    name: 'pov-characters',
    valueLabel: '<ids>',
    summary: '시점 교차가 서술자 카드를 만들 인물 id (쉼표로 구분)',
  },
  {
    name: 'person',
    valueLabel: '<value>',
    summary: `card create narrator: 인칭 (${narratorPersons.join(', ')})`,
  },
  {
    name: 'knowledge',
    valueLabel: '<value>',
    summary: `card create narrator: 지식 경계 (${narratorKnowledges.join(', ')})`,
  },
  {
    name: 'tense',
    valueLabel: '<value>',
    summary: `card create narrator: 시제 (${narrativeTenses.join(', ')})`,
  },
  { name: 'focal', valueLabel: '<id>', summary: 'card create narrator: 초점 인물 카드 slug' },
  { name: 'voice', valueLabel: '<text>', summary: 'card create narrator: 서술자 목소리 (쉼표로 구분)' },
  { name: 'target-words', valueLabel: '<n>', summary: '작품 계약: 목표 분량(자) / scene set: 그 씬의 목표 분량(자)' },
  { name: 'beat', valueLabel: '<n>', summary: 'scene set/unset: 고칠 비트 번호 (1부터)' },
  { name: 'text', valueLabel: '<text>', summary: 'scene set --beat: 비트 내용' },
  { name: 'cast', valueLabel: '<ids>', summary: 'scene set --beat: 비트에 나오는 인물 카드 (쉼표로 구분)' },
  { name: 'place', valueLabel: '<card>', summary: 'scene set --beat: 비트가 벌어지는 배경 카드 / chronology event: 사건이 벌어지는 곳 (배경 카드나 글)' },
  { name: 'time', valueLabel: '<text>', summary: 'scene set --beat: 비트의 시각. 글로 적으면 앞 비트에 견줘 읽습니다 («오후 4시», «다음 날 아침», «오후 2시부터 4시까지»)' },
  { name: 'aside', valueLabel: '<past|meanwhile>', summary: 'scene set --beat: 시간 순서에서 벗어난 비트 (past 는 회상, meanwhile 은 같은 때 다른 곳)' },
  { name: 'offscreen', valueLabel: '<card>', summary: 'scene set --beat: 이 비트부터 화면 밖에 있는 인물 (--doing 과 함께), scene unset --beat: 지울 항목의 인물' },
  { name: 'doing', valueLabel: '<text>', summary: 'scene set --beat --offscreen: 그 인물이 화면 밖에서 하는 일' },
  { name: 'at', valueLabel: '<card>', summary: 'scene set --beat --offscreen: 그 인물이 있는 곳' },
  { name: 'known', valueLabel: '<true|false|n>', summary: 'scene set --beat --offscreen: 시점 인물이 그 일을 아는지 (번호는 알게 되는 비트)' },
  { name: 'past', summary: 'chronology place: 앞 씬보다 이른 때를 회상으로 읽는 씬' },
  { name: 'day-one', valueLabel: '<text>', summary: 'chronology set: 1일째가 어떤 날인지' },
  { name: 'date', valueLabel: '<YYYY-MM-DD>', summary: 'chronology set: 1일째의 날짜 (날짜를 쓰는 작품만)' },
  { name: 'when', valueLabel: '<text>', summary: 'chronology event: 사건의 때 («3일째 아침», «2일째 오후 3시», «7년 전») / state interview --step --answer 2: 숨은 일의 때 (없으면 초고가 적은 때, 그다음 그 씬의 날)' },
  { name: 'drop', valueLabel: '<n,n>', summary: 'state interview --step --question passed: 그대로 받은 것 가운데 뺄 번호' },
  { name: 'unconfirmed', summary: 'draft generate, novel generate: 앞 씬에 답하지 않은 확인이 남아도 이번 실행만 씁니다 (확인 전의 것은 «확인 전»으로 표시해 전함)' },
  { name: 'what', valueLabel: '<text>', summary: 'chronology event: 무슨 일인지' },
  { name: 'who', valueLabel: '<cards>', summary: 'chronology event: 사건에 나오는 인물 카드 (쉼표로 구분) / chronology show: 그 인물이 나오는 줄만' },
  { name: 'knows', valueLabel: '<cards>', summary: 'chronology event: 처음부터 아는 인물 (비우면 --who 와 같음)' },
  { name: 'learns', valueLabel: '<card@scene,…>', summary: 'chronology event: 나중에 알게 되는 인물과 그 씬' },
  { name: 'reveal', valueLabel: '<scene>', summary: 'chronology event: 독자에게 밝히는 씬. 그 전에는 생성에 알리지 않습니다 / state interview --step --answer 2: 숨은 일을 밝힐 씬 (none 이면 밝히지 않음)' },
  { name: 'tell', summary: 'chronology event: 밝히기 전이라도 아는 인물이 나오는 씬의 생성에 알립니다 (--tell=false 로 끔)' },
  { name: 'break', valueLabel: '<true|false>', summary: 'scene set --beat: true 면 이 비트 앞에서 씬을 나누고(---), false 면 장소·시각이 바뀌어도 나누지 않습니다' },
  { name: 'chapters', valueLabel: '<n>', summary: '작품 계약: 장 수' },
  { name: 'scenes-per-chapter', valueLabel: '<n>', summary: '작품 계약: 장당 씬 수' },
  { name: 'concept', valueLabel: '<text>', summary: '작품 계약: 한 줄 콘셉트' },
  { name: 'description', valueLabel: '<text>', summary: '작품 계약: 설명' },
  { name: 'key', valueLabel: '<key>', summary: 'config set 이 바꿀 설정 키, card set/unset 의 진술 key' },
  { name: 'about', valueLabel: '<slug>', summary: 'card set/unset: 진술이 가리키는 상대 카드' },
  { name: 'sources', summary: 'card show: 진술마다 줄 번호와 출처를 보여 줍니다' },
  { name: 'history', summary: 'card show: 그 카드의 세션 기록을 보여 줍니다' },
  { name: 'propose', summary: '쓰지 않고 세션에 제안과 diff 만 남깁니다 (card apply 로 받음)' },
  { name: 'value', valueLabel: '<value>', summary: 'config set 이 넣을 값' },
  { name: 'dry-run', summary: '반영하지 않고 대상만 보고합니다' },
  { name: 'pending', summary: 'outline show: 적용을 기다리는 시놉시스 후보를 보여 줍니다' },
  { name: 'show', summary: 'manuscript review: 마지막 수정 계획을 읽기만 합니다 (모델 호출 없음)' },
  {
    name: 'scenes',
    valueLabel: '<범위>',
    summary: 'card interview: 질문을 뽑을 씬 (stem 을 쉼표로, 또는 3..5 처럼 번호 범위; 기본은 초안 없는 다음 씬들)',
  },
  { name: 'limit', valueLabel: '<n>', summary: 'card interview: 이 세션에서 답할 질문 수 상한' },
  {
    name: 'until-decided',
    summary: 'card interview: 축이 모두 정해지거나 보류될 때까지 작품의 모든 씬에서 묻고, 답 몇 개마다 카드 제안을 미리 정제합니다',
  },
  {
    name: 'reset-axes',
    summary: 'card interview: 축 어휘와 모든 카드의 표·작업 모델을 비우고 다시 뽑습니다 (카드는 그대로)',
  },
  {
    name: 'ask-known',
    summary: 'card interview: 카드에 이미 적힌 상대별 호칭·말투도 다시 묻습니다',
  },
  {
    name: 'step',
    summary: 'card interview, scene plot, chronology interview, state interview: 한 단계만 돌고 질문을 JSON 으로 내고 끝냅니다 (--json 필요, 에이전트가 작가에게 질문을 전할 때)',
  },
  { name: 'session', valueLabel: '<id>', summary: 'card interview --step: 이을 세션 (생략하면 그 카드의 열린 세션)' },
  { name: 'question', valueLabel: '<id>', summary: 'scene plot --step: 답하는 질문 (start, appointments) / chronology interview --step: 답하는 제안 / state interview --step: 답하는 질문 (c1…, motifs, passed)' },
  { name: 'gaps', summary: 'scene plot: 비트는 두고, 인물이 빠졌다 다시 나오는 빈 곳에 화면 밖 항목만 채웁니다 (모델 호출 하나)' },
  { name: 'every-day', valueLabel: '<card>', summary: 'scene plot --step --question appointments: 매일 그런 약속이면 그 카드에 사실 제안으로도 남깁니다 (card apply 로 받음)' },
  { name: 'answer', valueLabel: '<n>', summary: 'card interview, scene plot --step, chronology interview --step: 작가가 고른 선택지 번호 / state interview --step: 1 받는다 · 2 숨은 일 · 3 버린다, motifs 는 받을 번호들 (0 = 없음)' },
  { name: 'write', valueLabel: '<text>', summary: 'card interview, scene plot --step: 작가가 직접 쓴 답 / chronology interview --step, chronology take, state interview --step: 고쳐서 받는 글' },
  { name: 'skip', summary: 'card interview, scene plot --step, chronology interview --step, state interview --step: 이 질문을 건너뜁니다' },
  { name: 'confirm', valueLabel: '<n>', summary: 'card interview --step: 직접 쓴 답을 읽은 값 확인 (1 = 맞다)' },
  { name: 'rename', valueLabel: '<name>', summary: 'card interview --step: 직접 쓴 답에 새 값 이름을 붙입니다' },
  { name: 'finish', summary: 'card interview --step: 세션을 끝내고 카드 제안으로 증류합니다 / scene plot --step: 남은 질문을 두고 비트를 씁니다 / chronology interview --step: 남은 제안을 두고 끝냅니다 / state interview --step: 남은 질문을 두고 끝냅니다' },
  { name: 'abandon', summary: 'card interview --step: 증류 없이 세션을 닫습니다 (답한 표는 남음)' },
  {
    name: 'replace-candidates',
    summary: 'notes absorb: 앞선 흡수가 남긴 노트 후보를 버리고 이번 후보만 남깁니다',
  },
  { name: 'json', summary: '결과를 JSON 으로 stdout 에 출력합니다 (실패도 JSON)' },
  { name: 'quiet', summary: '진행 로그를 숨깁니다 (기본: 터미널이면 stderr 에 표시)' },
  { name: 'verbose', summary: '터미널이 아니어도 진행 로그를 stderr 에 출력합니다' },
  { name: 'no-color', summary: '색을 끕니다 (NO_COLOR 환경 변수와 같음)' },
  { name: 'version', summary: '버전을 출력합니다 (-v)' },
  { name: 'help', summary: '이 도움말 또는 <명령> --help (-h)' },
];

export const booleanFlagNames: ReadonlySet<string> = new Set(
  flagCatalog.filter((flag) => flag.valueLabel === undefined).map((flag) => flag.name),
);

export const valueFlagNames: ReadonlySet<string> = new Set(
  flagCatalog.filter((flag) => flag.valueLabel !== undefined).map((flag) => flag.name),
);

export function findFlagSpec(name: string): FlagSpec | undefined {
  return flagCatalog.find((flag) => flag.name === name);
}
