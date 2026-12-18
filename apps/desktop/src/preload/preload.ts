import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import { currentWorkChannel, screenMessageChannel } from '@/preload/hostChannels';

contextBridge.exposeInMainWorld('storyboardHost', {
  send: (message: unknown): void => {
    ipcRenderer.send(screenMessageChannel, message);
  },
  onMessage: (listener: (message: unknown) => void): (() => void) => {
    const forward = (_event: IpcRendererEvent, message: unknown): void => listener(message);
    ipcRenderer.on(screenMessageChannel, forward);
    return (): void => {
      ipcRenderer.removeListener(screenMessageChannel, forward);
    };
  },
  readCurrentWork: (): Promise<unknown> => ipcRenderer.invoke(currentWorkChannel),
});
