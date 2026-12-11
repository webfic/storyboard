import type { ContractFieldKey } from '@storyboard/story-format';

export interface GenerationContractReadiness {
  readonly isReady: boolean;
  readonly missing: ContractFieldKey[];
  readonly warnings: string[];
}
