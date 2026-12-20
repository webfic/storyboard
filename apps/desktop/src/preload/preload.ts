import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import {
  currentWorkChannel,
  finishSavingChannel,
  savingFinishedChannel,
  screenMessageChannel,
} from '@/preload/hostChannels';

const nothingToSave = async (): Promise<boolean> => true;
let finishSaving: () => Promise<boolean> = nothingToSave;

ipcRenderer.on(finishSavingChannel, async (): Promise<void> => {
  ipcRenderer.send(savingFinishedChannel, await finishSaving().catch((): boolean => false));
});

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
  onWindowLeaving: (save: () => Promise<boolean>): (() => void) => {
    finishSaving = save;
    return (): void => {
      finishSaving = nothingToSave;
    };
  },
  readCurrentWork: (): Promise<unknown> => ipcRenderer.invoke(currentWorkChannel),
});
