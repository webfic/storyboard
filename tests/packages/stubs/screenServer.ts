import type { DisposableHandle } from '@storyboard/story-contracts';

import type { IRpcChannel } from '../../../packages/story-rpc-host/src/rpcChannel';
import {
  ScreenRpcServer,
  type StoryboardRpcHandlers,
} from '../../../packages/story-rpc-host/src/screenRpcServer';

export function attachScreenServer(
  channel: IRpcChannel,
  handlers: StoryboardRpcHandlers,
): DisposableHandle {
  return new ScreenRpcServer({ handlers }).attach(channel);
}
