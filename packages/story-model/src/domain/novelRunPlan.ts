import { type NovelRunState } from '#model/domain/files/novelRunState';

export function isResumable(state: NovelRunState | undefined): state is NovelRunState {
  return state !== undefined && (state.status === 'paused' || state.status === 'failed');
}
