import type { StudioChatTurn } from '#model/records/studioChat';

export function countPendingProposals(turns: readonly StudioChatTurn[]): number {
  return turns.filter(
    (turn) => turn.role === 'assistant' && turn.kind === 'proposal' && turn.status === 'pending',
  ).length;
}
