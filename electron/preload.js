const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  platform: process.platform,
  onShortcut: (callback) => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('nav-shortcut', handler);
    return () => ipcRenderer.removeListener('nav-shortcut', handler);
  },
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  printReceipt: () => ipcRenderer.invoke('print-window'),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
});
