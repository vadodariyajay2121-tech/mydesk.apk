const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('electronAPI', {
  launchTracesUtility: () => ipcRenderer.invoke('launch-traces-utility')
});
