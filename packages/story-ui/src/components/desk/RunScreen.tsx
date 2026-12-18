import type { StoryboardResponsePayload } from '@storyboard/story-rpc';
import React, { useCallback, useEffect, useState } from 'react';

import { RunDrawer } from '#ui/components/desk/RunDrawer';
import { callRpc } from '#ui/lib/rpcClient';
import type { IRpcTransport } from '#ui/lib/rpcTransport';
import { useHostMessages, useScreenTransport } from '#ui/lib/screenTransport';
import type { SceneListItem, StoryboardEventMessage } from '#ui/lib/types';

export interface RunScreenProps {
  readonly onOpenScene: (stem: string) => void;
}

export function RunScreen({ onOpenScene }: RunScreenProps): React.ReactElement {
  const transport: IRpcTransport = useScreenTransport();
  const [scenes, setScenes] = useState<readonly SceneListItem[]>([]);
  const [listVersion, setListVersion] = useState<number>(0);

  useEffect(() => {
    let isStillShown: boolean = true;
    void callRpc<StoryboardResponsePayload<'scenes.list'>>(transport, 'scenes.list', {}).then(
      (listed: StoryboardResponsePayload<'scenes.list'>) => {
        if (isStillShown) {
          setScenes(listed.scenes);
        }
      },
    );
    return (): void => {
      isStillShown = false;
    };
  }, [transport, listVersion]);

  const receiveHostMessage: (message: unknown) => void = useCallback((message: unknown): void => {
    const event: StoryboardEventMessage = message as StoryboardEventMessage;
    if (event.type === 'event' && event.method === 'scenes.listChanged') {
      setListVersion((version: number): number => version + 1);
    }
  }, []);
  useHostMessages(receiveHostMessage);

  return (
    <div className="p-4">
      <RunDrawer scenes={scenes} selectedStem={undefined} onSelectScene={onOpenScene} />
    </div>
  );
}
