import type { ChronologyEvent } from '#format/format/chronology';

export type ChronologyCheckReason = 'secret' | 'no-knower';

export interface ToldChronologyLine {
  readonly event: string;
  readonly line: string;
}

export interface CheckOnlyChronologyEvent extends ToldChronologyLine {
  readonly why: ChronologyCheckReason;
}

export interface ToldChronology {
  readonly gap?: string;
  readonly told: readonly ToldChronologyLine[];
  readonly checkOnly: readonly CheckOnlyChronologyEvent[];
  readonly overLimit?: readonly string[];
}

export interface ChronologyHashInput {
  readonly gap?: string;
  readonly told: readonly ChronologyEvent[];
  readonly checkOnly: readonly ChronologyEvent[];
}
