'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function onChannel(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('chippuAPI', Object.freeze({
  shakeWindow: () => ipcRenderer.invoke('chippu:shake-window'),
  writeLog: (entry) => ipcRenderer.invoke('chippu:write-log', entry),
  getLogs: () => ipcRenderer.invoke('chippu:get-logs'),
  getSettings: () => ipcRenderer.invoke('chippu:get-settings'),
  updateSettings: (patch) => ipcRenderer.invoke('chippu:update-settings', patch),
  selectLogDestination: (mode) => ipcRenderer.invoke('chippu:select-log-destination', mode),
  setAvatar: (avatarId) => ipcRenderer.invoke('chippu:set-avatar', avatarId),
  openWorkspace: () => ipcRenderer.invoke('chippu:open-workspace'),
  closeWorkspace: () => ipcRenderer.invoke('chippu:close-workspace'),
  focusTask: (payload) => ipcRenderer.invoke('chippu:focus-task', payload),
  onHoverChange: (callback) => onChannel('chippu:hover', callback),
  onSettingsChanged: (callback) => onChannel('chippu:settings-changed', callback),
  onLogsChanged: (callback) => onChannel('chippu:logs-changed', callback),
  onFocusTask: (callback) => onChannel('chippu:focus-task', callback),
  quit: () => ipcRenderer.invoke('chippu:quit'),
}));
