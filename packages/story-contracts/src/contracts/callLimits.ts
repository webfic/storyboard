import type { AiProviderId } from '#contracts/contracts/providerCatalog';

export const defaultCallsTogether: number = 4;
export const fewestCallsTogether: number = 1;
export const mostCallsTogether: number = 8;

export interface CallLimits {
  readonly stage: number;
  readonly providers: Readonly<Partial<Record<AiProviderId, number>>>;
}

export const defaultCallLimits: CallLimits = { stage: defaultCallsTogether, providers: {} };

export function findSmallerCallLimit(
  limits: CallLimits,
  providerIds: readonly (AiProviderId | undefined)[],
): number {
  const providerLimits: number[] = providerIds.flatMap((providerId) => {
    const limit: number | undefined =
      providerId === undefined ? undefined : limits.providers[providerId];
    return limit === undefined ? [] : [limit];
  });

  return Math.min(limits.stage, ...providerLimits);
}

export function providerCallsTogetherKey(providerId: AiProviderId): string {
  return `providers.${providerId}.callsTogether`;
}

export function providerCallsAcknowledgedKey(providerId: AiProviderId): string {
  return `providers.${providerId}.callsTogetherAcknowledged`;
}

export function isCallsTogetherInRange(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= fewestCallsTogether &&
    value <= mostCallsTogether
  );
}
