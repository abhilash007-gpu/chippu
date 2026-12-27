'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chippuAPI', Object.freeze({
  shakeWindow: () => ipcRenderer.invoke('chippu:shake-window'),
  writeLog: (entry) => ipcRenderer.invoke('chippu:write-log', entry),
  getSettings: () => ipcRenderer.invoke('chippu:get-settings'),
  selectLogDestination: (mode) => ipcRenderer.invoke('chippu:select-log-destination', mode),
  setAvatar: (avatarId) => ipcRenderer.invoke('chippu:set-avatar', avatarId),
  onHoverChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, isHovered) => callback(Boolean(isHovered));
    ipcRenderer.on('chippu:hover', handler);
    return () => ipcRenderer.removeListener('chippu:hover', handler);
  },
  quit: () => ipcRenderer.invoke('chippu:quit'),
}));
