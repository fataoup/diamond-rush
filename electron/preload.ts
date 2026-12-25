import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('diamondRushAPI', {
  loadSave: (): Promise<string | null> => ipcRenderer.invoke('save:load'),
  writeSave: (json: string): Promise<void> => ipcRenderer.invoke('save:write', json),
  getPlatform: (): string => process.platform,
});
