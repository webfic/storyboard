import type { StudioChatTurn } from '@storyboard/story-contracts';

export function countPendingProposals(turns: readonly StudioChatTurn[]): number {
  return turns.filter(
    (turn) => turn.role === 'assistant' && turn.kind === 'proposal' && turn.status === 'pending',
  ).length;
}
