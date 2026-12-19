interface WordAmount {
  readonly word: string;
  readonly amount: number;
}

const nativeTens: readonly WordAmount[] = [
  { word: '열', amount: 10 },
  { word: '스물', amount: 20 },
  { word: '스무', amount: 20 },
  { word: '서른', amount: 30 },
  { word: '마흔', amount: 40 },
  { word: '쉰', amount: 50 },
  { word: '예순', amount: 60 },
  { word: '일흔', amount: 70 },
  { word: '여든', amount: 80 },
  { word: '아흔', amount: 90 },
];

const nativeOnes: readonly WordAmount[] = [
  { word: '한', amount: 1 },
  { word: '두', amount: 2 },
  { word: '세', amount: 3 },
  { word: '석', amount: 3 },
  { word: '서', amount: 3 },
  { word: '네', amount: 4 },
  { word: '넉', amount: 4 },
  { word: '너', amount: 4 },
  { word: '다섯', amount: 5 },
  { word: '여섯', amount: 6 },
  { word: '일곱', amount: 7 },
  { word: '여덟', amount: 8 },
  { word: '아홉', amount: 9 },
];

const sinoDigits: readonly WordAmount[] = ['일', '이', '삼', '사', '오', '육', '칠', '팔', '구'].map(
  (word: string, index: number): WordAmount => ({ word, amount: index + 1 }),
);

const dayWords: readonly WordAmount[] = [
  { word: '하루', amount: 1 },
  { word: '이틀', amount: 2 },
  { word: '사흘', amount: 3 },
  { word: '나흘', amount: 4 },
  { word: '닷새', amount: 5 },
  { word: '엿새', amount: 6 },
  { word: '이레', amount: 7 },
  { word: '여드레', amount: 8 },
  { word: '아흐레', amount: 9 },
  { word: '열흘', amount: 10 },
  { word: '보름', amount: 15 },
];

const monthsInHalfYear: number = 6;
const daysInHalfMonth: number = 15;
const notAfterHangul: string = '(?<![가-힣])';
const notBeforeHangul: string = '(?![가-힣])';
const beforeAgoUnit: string = '(?=\\s*(?:년|해|개월|달|주|일(?!째)))';

function nativeNumbers(): WordAmount[] {
  const tens: readonly (WordAmount | undefined)[] = [undefined, ...nativeTens];
  const ones: readonly (WordAmount | undefined)[] = [undefined, ...nativeOnes];
  return tens.flatMap((ten: WordAmount | undefined): WordAmount[] =>
    ones
      .filter((one: WordAmount | undefined): boolean => (ten !== undefined || one !== undefined) && !(ten?.word === '스무' && one !== undefined))
      .map((one: WordAmount | undefined): WordAmount => ({
        word: `${ten?.word ?? ''}${one?.word ?? ''}`,
        amount: (ten?.amount ?? 0) + (one?.amount ?? 0),
      })),
  );
}

function sinoNumbers(): WordAmount[] {
  const tens: readonly (WordAmount | undefined)[] = [undefined, ...sinoDigits.slice(1)];
  const ones: readonly (WordAmount | undefined)[] = [undefined, ...sinoDigits];
  const withTen: WordAmount[] = tens.flatMap((ten: WordAmount | undefined): WordAmount[] =>
    ones.map((one: WordAmount | undefined): WordAmount => ({
      word: `${ten?.word ?? ''}십${one?.word ?? ''}`,
      amount: (ten?.amount ?? 1) * 10 + (one?.amount ?? 0),
    })),
  );
  return [...withTen, ...sinoDigits];
}

function alternationOf(amounts: readonly WordAmount[]): string {
  return [...amounts]
    .sort((left: WordAmount, right: WordAmount): number => right.word.length - left.word.length)
    .map(({ word }: WordAmount): string => word)
    .join('|');
}

const numberWords: readonly WordAmount[] = [...nativeNumbers(), ...sinoNumbers()];
const amountOfNumberWord: ReadonlyMap<string, number> = new Map(numberWords.map(({ word, amount }) => [word, amount]));
const amountOfDayWord: ReadonlyMap<string, number> = new Map(dayWords.map(({ word, amount }) => [word, amount]));
const weekWordPattern: RegExp = new RegExp(`${notAfterHangul}일주일${notBeforeHangul}`, 'g');
const dayWordPattern: RegExp = new RegExp(`${notAfterHangul}(${alternationOf(dayWords)})${notBeforeHangul}`, 'g');
const numberWordPattern: RegExp = new RegExp(`${notAfterHangul}(${alternationOf(numberWords)})${beforeAgoUnit}`, 'g');
const yearsAndHalfPattern: RegExp = /(\d+)\s*(?:년|해)\s*반(?![가-힣])/g;
const monthsAndHalfPattern: RegExp = /(\d+)\s*(?:개월|달)\s*반(?![가-힣])/g;
const halfYearPattern: RegExp = /(?<![가-힣])반\s*(?:년|해)(?![가-힣])/g;

export function spellAgoInDigits(text: string): string {
  return text
    .replace(weekWordPattern, '1주')
    .replace(dayWordPattern, (word: string): string => `${amountOfDayWord.get(word) ?? word}일`)
    .replace(numberWordPattern, (word: string): string => String(amountOfNumberWord.get(word) ?? word))
    .replace(yearsAndHalfPattern, (_whole: string, years: string): string => `${years}년 ${monthsInHalfYear}개월`)
    .replace(monthsAndHalfPattern, (_whole: string, months: string): string => `${months}개월 ${daysInHalfMonth}일`)
    .replace(halfYearPattern, `${monthsInHalfYear}개월`);
}
