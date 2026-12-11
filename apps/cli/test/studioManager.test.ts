import { afterEach, describe, expect, it, vi } from 'vitest';

import { StudioChatUseCase } from '../../../packages/story-app/src/studio/studioChatUseCase';
import {
  StudioManager,
  type StudioManagerDependencies,
} from '../../../packages/story-app/src/studio/studioManager';

describe('StudioManager.chat', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([true, false])(
    'passes the studio validation setting (%s) to the chat',
    async (isEnabled) => {
      const execute = vi.spyOn(StudioChatUseCase.prototype, 'execute').mockResolvedValue([]);
      const manager = new StudioManager({
        configBridge: { isStudioValidationEnabled: () => isEnabled },
      } as unknown as StudioManagerDependencies);

      await manager.chat({ message: '안녕' } as never);

      expect(execute).toHaveBeenCalledWith(
        expect.objectContaining({ message: '안녕', isValidationEnabled: isEnabled }),
      );
    },
  );
});
