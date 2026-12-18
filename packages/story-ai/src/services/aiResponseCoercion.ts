import {
  isWithdrawnFinding,
  type AiMessage,
  type Severity,
  type UsageAttribution,
} from '@storyboard/story-contracts';
import type { PromptArtifact } from '#ai/prompts/types';

type UntypedFields = Readonly<Record<string, unknown>>;

export interface GrammarIssue {
  readonly start: number;
  readonly end: number;
  readonly original: string;
  readonly suggestion: string;
  readonly reason: string;
}

export interface ContinuityIssue {
  readonly start: number;
  readonly end: number;
  readonly original: string;
  readonly reason: string;
  readonly severity: Severity;
  readonly sceneStem?: string;
  readonly secret?: boolean;
}

const secretShingleLength: number = 6;

function isSecretReference(value: unknown): boolean {
  return value === true || (typeof value === 'number' && value > 0) || (typeof value === 'string' && /^\d+$/.test(value.trim()));
}

function normalizeForMatch(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, '');
}

function shinglesOf(text: string): ReadonlySet<string> {
  const normalized: string = normalizeForMatch(text);
  const shingles: Set<string> = new Set<string>();
  for (let start: number = 0; start + secretShingleLength <= normalized.length; start += 1) {
    shingles.add(normalized.slice(start, start + secretShingleLength));
  }

  return shingles;
}

function sharesSecretText(reason: string, secrets: readonly string[]): boolean {
  const reasonShingles: ReadonlySet<string> = shinglesOf(reason);
  return secrets.some((secret) => [...shinglesOf(secret)].some((shingle) => reasonShingles.has(shingle)));
}

export function markSecretIssue(issue: ContinuityIssue, secrets: readonly string[]): ContinuityIssue {
  if (issue.secret === true || secrets.length === 0 || !sharesSecretText(issue.reason, secrets)) {
    return issue;
  }

  return { ...issue, secret: true };
}

export function isAttributed(attribution: UsageAttribution): boolean {
  return Boolean(attribution.primary) || (attribution.participants?.length ?? 0) > 0;
}

export function toGrammarIssue(value: unknown): GrammarIssue[] {
  if (!value || typeof value !== 'object') {
    return [];
  }

  const candidate: UntypedFields = value as UntypedFields;

  if (
    typeof candidate.start !== 'number' ||
    typeof candidate.end !== 'number' ||
    typeof candidate.original !== 'string' ||
    typeof candidate.suggestion !== 'string' ||
    typeof candidate.reason !== 'string'
  ) {
    return [];
  }

  if (candidate.start < 0 || candidate.end < candidate.start) {
    return [];
  }

  return [
    {
      start: candidate.start,
      end: candidate.end,
      original: candidate.original,
      suggestion: candidate.suggestion,
      reason: candidate.reason,
    },
  ];
}

export function toContinuityIssue(value: unknown): ContinuityIssue[] {
  if (!value || typeof value !== 'object' || isWithdrawnFinding(value)) {
    return [];
  }

  const candidate: UntypedFields = value as UntypedFields;

  if (
    typeof candidate.start !== 'number' ||
    typeof candidate.end !== 'number' ||
    typeof candidate.original !== 'string' ||
    typeof candidate.reason !== 'string'
  ) {
    return [];
  }

  if (candidate.start < 0 || candidate.end < candidate.start) {
    return [];
  }

  const severity: Severity = candidate.severity === 'low' ? 'low' : 'high';

  return [
    {
      start: candidate.start,
      end: candidate.end,
      original: candidate.original,
      reason: candidate.reason,
      severity,
      ...(typeof candidate.sceneStem === 'string' && candidate.sceneStem.trim().length > 0
        ? { sceneStem: candidate.sceneStem.trim() }
        : {}),
      ...(isSecretReference(candidate.secret) ? { secret: true } : {}),
    },
  ];
}

export function toPromptMessages(artifact: PromptArtifact): readonly AiMessage[] {
  const prefix: AiMessage[] =
    artifact.userPrefix === undefined || artifact.userPrefix.trim().length === 0
      ? []
      : [
          {
            role: 'user',
            content: artifact.userPrefix,
            cacheBoundary: true,
            ...(artifact.prefixCacheTtl === undefined ? {} : { cacheTtl: artifact.prefixCacheTtl }),
          },
        ];

  return [{ role: 'system', content: artifact.system }, ...prefix, { role: 'user', content: artifact.user }];
}
