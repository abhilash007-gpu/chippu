'use strict';

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const {
  DEFAULT_LOG_FILENAME,
  appendLogEntry,
  readLogEntries,
  resolveLogFilePath,
} = require('./logger');

const BASE_WIDTH = 266;
const BASE_HEIGHT = 348;
const MIN_WIDGET_SCALE = 0.65;
const MAX_WIDGET_SCALE = 2.0;

const SIZE_PRESETS = {
  small: 0.82,
  medium: 1.0,
  large: 1.25,
};

function clampScale(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1.0;
  return Math.round(Math.min(MAX_WIDGET_SCALE, Math.max(MIN_WIDGET_SCALE, num)) * 100) / 100;
}

const SHAKE_DURATION_MS = 2000;
const SHAKE_INTERVAL_MS = 40;
const SHAKE_MAX_OFFSET_PX = 7;

const VALID_AVATAR_ID = /^[a-z0-9_]{1,32}$/;

let mainWindow = null;
let workspaceWindow = null;
let shakeTimer = null;
let shakeRestorePos = null;
let hoverPollTimer = null;
let lastHoverState = false;

function getDefaultLogPath() {
  return path.join(app.getPath('documents'), DEFAULT_LOG_FILENAME);
}

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function sanitizeTodos(rawTodos) {
  if (!Array.isArray(rawTodos)) return [];
  return rawTodos
    .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
    .slice(0, 50)
    .map((t, idx) => ({
      id: typeof t.id === 'string' && t.id ? t.id : `todo_${idx}_${Date.now()}`,
      text: t.text.trim().slice(0, 48),
      done: Boolean(t.done),
    }));
}

function loadSettings() {
  const settingsPath = getSettingsPath();
  const fallback = {
    logPath: getDefaultLogPath(),
    logType: 'file',
    logConfigured: false,
    avatarId: 'octopus',
    alwaysOnTop: true,
    endChime: true,
    widgetSize: 'medium',
    todos: [],
  };

  try {
    if (!fs.existsSync(settingsPath)) {
      return fallback;
    }
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    const logPath =
      typeof raw.logPath === 'string' && raw.logPath.trim().length > 0
        ? raw.logPath
        : fallback.logPath;
    const logType = raw.logType === 'folder' || raw.logType === 'file' ? raw.logType : 'file';
    const avatarId =
      typeof raw.avatarId === 'string' && VALID_AVATAR_ID.test(raw.avatarId)
        ? raw.avatarId
        : 'octopus';
    const widgetSize =
      raw.widgetSize === 'small' ||
      raw.widgetSize === 'medium' ||
      raw.widgetSize === 'large' ||
      raw.widgetSize === 'custom'
        ? raw.widgetSize
        : 'medium';
    const widgetScale =
      typeof raw.widgetScale === 'number'
        ? clampScale(raw.widgetScale)
        : (SIZE_PRESETS[widgetSize] || 1.0);

    return {
      logPath,
      logType,
      logConfigured: Boolean(raw.logConfigured),
      avatarId,
      alwaysOnTop: raw.alwaysOnTop !== undefined ? Boolean(raw.alwaysOnTop) : true,
      endChime: raw.endChime !== undefined ? Boolean(raw.endChime) : true,
      widgetSize,
      widgetScale,
      todos: sanitizeTodos(raw.todos),
    };
  } catch {
    return fallback;
  }
}

function saveSettings(settings) {
  const settingsPath = getSettingsPath();
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
}

function summarizeSettings(settings) {
  const resolvedFile = resolveLogFilePath(settings.logPath, settings.logType);
  return {
    logPath: settings.logPath,
    logType: settings.logType,
    logFile: resolvedFile,
    logLabel:
      settings.logType === 'folder'
        ? `${path.basename(settings.logPath)}/${DEFAULT_LOG_FILENAME}`
        : path.basename(settings.logPath),
    logConfigured: settings.logConfigured,
    avatarId: settings.avatarId,
    alwaysOnTop: settings.alwaysOnTop,
    endChime: settings.endChime,
    widgetSize: settings.widgetSize,
    widgetScale: clampScale(settings.widgetScale ?? SIZE_PRESETS[settings.widgetSize] ?? 1.0),
    todos: settings.todos,
  };
}

function broadcast(channel, payload) {
  [mainWindow, workspaceWindow].forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  });
}

function applyWidgetSettings(settings) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setAlwaysOnTop(Boolean(settings.alwaysOnTop), 'floating');
  const scale = clampScale(settings.widgetScale ?? SIZE_PRESETS[settings.widgetSize] ?? 1.0);
  const targetW = Math.round(BASE_WIDTH * scale);
  const targetH = Math.round(BASE_HEIGHT * scale);
  const [curW, curH] = mainWindow.getContentSize();
  if (curW !== targetW || curH !== targetH) {
    mainWindow.setResizable(true);
    mainWindow.setContentSize(targetW, targetH, false);
    mainWindow.setResizable(false);
  }
}

function stopShake() {
  if (shakeTimer) {
    clearInterval(shakeTimer);
    shakeTimer = null;
  }
  if (shakeRestorePos && mainWindow && !mainWindow.isDestroyed()) {
    const [bx, by] = shakeRestorePos;
    mainWindow.setPosition(bx, by, false);
  }
  shakeRestorePos = null;
}

function startShake() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  stopShake();

  const [baseX, baseY] = mainWindow.getPosition();
  shakeRestorePos = [baseX, baseY];
  const startedAt = Date.now();

  shakeTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      stopShake();
      return;
    }
    if (Date.now() - startedAt >= SHAKE_DURATION_MS) {
      stopShake();
      return;
    }
    const dx = Math.floor(Math.random() * (SHAKE_MAX_OFFSET_PX * 2 + 1)) - SHAKE_MAX_OFFSET_PX;
    const dy = Math.floor(Math.random() * (SHAKE_MAX_OFFSET_PX * 2 + 1)) - SHAKE_MAX_OFFSET_PX;
    mainWindow.setPosition(baseX + dx, baseY + dy, false);
  }, SHAKE_INTERVAL_MS);
}

async function promptForLogDestination(parentWindow, mode) {
  const targetWin =
    parentWindow && !parentWindow.isDestroyed() ? parentWindow : mainWindow;
  const settings = loadSettings();
  const defaultPath = settings.logPath || getDefaultLogPath();

  let chosenMode = mode;
  if (!chosenMode || chosenMode === 'prompt') {
    const choice = await dialog.showMessageBox(targetWin, {
      type: 'question',
      title: 'chippu log location',
      message: 'Where should chippu save your Pomodoro logs?',
      detail: `Choose your Obsidian vault folder (appends to ${DEFAULT_LOG_FILENAME}), pick a specific Markdown file, or use the default:\n${getDefaultLogPath()}`,
      buttons: ['Choose Folder / Vault', 'Choose Markdown File', 'Use Default'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (choice.response === 0) {
      chosenMode = 'folder';
    } else if (choice.response === 1) {
      chosenMode = 'file';
    } else {
      chosenMode = 'default';
    }
  }

  if (chosenMode === 'default') {
    const next = {
      ...settings,
      logPath: getDefaultLogPath(),
      logType: 'file',
      logConfigured: true,
    };
    saveSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    broadcast('chippu:logs-changed', readLogEntries(next.logPath, next.logType));
    return { updated: true, settings: summary };
  }

  if (chosenMode === 'new-folder') {
    const res = await dialog.showSaveDialog(targetWin, {
      title: 'Create a separate folder for Pomodoro logs',
      buttonLabel: 'Create Folder',
      defaultPath: path.join(app.getPath('documents'), 'chippu-logs'),
      properties: ['createDirectory', 'dontAddToRecent'],
    });
    if (res.canceled || !res.filePath) {
      return { updated: false, settings: summarizeSettings(settings) };
    }
    let folderPath = res.filePath;
    if (fs.existsSync(folderPath) && !fs.statSync(folderPath).isDirectory()) {
      folderPath = path.dirname(folderPath);
    }
    fs.mkdirSync(folderPath, { recursive: true });
    const logFile = path.join(folderPath, DEFAULT_LOG_FILENAME);
    if (!fs.existsSync(logFile)) {
      fs.writeFileSync(logFile, '# Pomodoro Logs\n\n', 'utf8');
    }
    const next = {
      ...settings,
      logPath: folderPath,
      logType: 'folder',
      logConfigured: true,
    };
    saveSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    broadcast('chippu:logs-changed', readLogEntries(next.logPath, next.logType));
    return { updated: true, settings: summary };
  }

  if (chosenMode === 'folder') {
    const res = await dialog.showOpenDialog(targetWin, {
      title: 'Select Obsidian vault or log folder',
      defaultPath:
        settings.logType === 'folder' ? defaultPath : path.dirname(defaultPath),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return { updated: false, settings: summarizeSettings(settings) };
    }
    const next = {
      ...settings,
      logPath: res.filePaths[0],
      logType: 'folder',
      logConfigured: true,
    };
    saveSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    broadcast('chippu:logs-changed', readLogEntries(next.logPath, next.logType));
    return { updated: true, settings: summary };
  }

  if (chosenMode === 'file') {
    const res = await dialog.showSaveDialog(targetWin, {
      title: 'Select or create Pomodoro Markdown log file',
      defaultPath:
        settings.logType === 'file'
          ? defaultPath
          : path.join(defaultPath, DEFAULT_LOG_FILENAME),
      filters: [
        { name: 'Markdown Files', extensions: ['md', 'markdown'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['createDirectory', 'dontAddToRecent'],
    });
    if (res.canceled || !res.filePath) {
      return { updated: false, settings: summarizeSettings(settings) };
    }
    const next = {
      ...settings,
      logPath: res.filePath,
      logType: 'file',
      logConfigured: true,
    };
    saveSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    broadcast('chippu:logs-changed', readLogEntries(next.logPath, next.logType));
    return { updated: true, settings: summary };
  }

  return { updated: false, settings: summarizeSettings(settings) };
}

function startHoverPolling() {
  stopHoverPolling();
  lastHoverState = false;
  hoverPollTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      stopHoverPolling();
      return;
    }
    try {
      const cursor = screen.getCursorScreenPoint();
      const b = mainWindow.getBounds();
      const inside =
        cursor.x >= b.x &&
        cursor.x <= b.x + b.width &&
        cursor.y >= b.y &&
        cursor.y <= b.y + b.height;
      if (inside !== lastHoverState) {
        lastHoverState = inside;
        mainWindow.webContents.send('chippu:hover', inside);
      }
    } catch {
      // Ignore transient display errors
    }
  }, 100);
}

function stopHoverPolling() {
  if (hoverPollTimer) {
    clearInterval(hoverPollTimer);
    hoverPollTimer = null;
  }
}

function openWorkspaceWindow() {
  if (workspaceWindow && !workspaceWindow.isDestroyed()) {
    if (workspaceWindow.isMinimized()) workspaceWindow.restore();
    workspaceWindow.show();
    workspaceWindow.focus();
    return;
  }

  workspaceWindow = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 860,
    minHeight: 600,
    backgroundColor: '#fbf6ee',
    title: 'Chippu — Todo, Logs & Simple Settings',
    icon: path.join(__dirname, 'assets', 'chippu.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });

  workspaceWindow.removeMenu();
  workspaceWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  workspaceWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  workspaceWindow.loadFile(path.join(__dirname, 'renderer', 'workspace.html'));

  workspaceWindow.on('closed', () => {
    workspaceWindow = null;
  });
}

function createWindow() {
  const settings = loadSettings();
  const scale = clampScale(settings.widgetScale ?? SIZE_PRESETS[settings.widgetSize] ?? 1.0);

  mainWindow = new BrowserWindow({
    width: Math.round(BASE_WIDTH * scale),
    height: Math.round(BASE_HEIGHT * scale),
    useContentSize: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    thickFrame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    alwaysOnTop: Boolean(settings.alwaysOnTop),
    skipTaskbar: false,
    title: 'chippu',
    icon: path.join(__dirname, 'assets', 'chippu.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);
  mainWindow.setAlwaysOnTop(Boolean(settings.alwaysOnTop), 'floating');
  if (process.platform === 'darwin') {
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    try {
      mainWindow.setVisibleOnAllWorkspaces(true);
    } catch {
      // Ignore on platforms where unsupported
    }
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', async () => {
    startHoverPolling();
    const current = loadSettings();
    if (!current.logConfigured) {
      await promptForLogDestination(mainWindow, 'prompt');
    }
  });

  mainWindow.on('closed', () => {
    stopHoverPolling();
    stopShake();
    if (workspaceWindow && !workspaceWindow.isDestroyed()) {
      workspaceWindow.close();
    }
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('chippu:shake-window', () => {
    startShake();
    return true;
  });

  ipcMain.handle('chippu:get-settings', () => {
    return summarizeSettings(loadSettings());
  });

  ipcMain.handle('chippu:update-settings', (_event, patch) => {
    if (!patch || typeof patch !== 'object') {
      throw new Error('Invalid settings patch.');
    }
    const current = loadSettings();
    const next = { ...current };

    if (typeof patch.alwaysOnTop === 'boolean') {
      next.alwaysOnTop = patch.alwaysOnTop;
    }
    if (typeof patch.endChime === 'boolean') {
      next.endChime = patch.endChime;
    }
    if (patch.widgetSize === 'small' || patch.widgetSize === 'medium' || patch.widgetSize === 'large' || patch.widgetSize === 'custom') {
      next.widgetSize = patch.widgetSize;
      if (patch.widgetSize !== 'custom' && typeof patch.widgetScale !== 'number') {
        next.widgetScale = SIZE_PRESETS[patch.widgetSize];
      }
    }
    if (typeof patch.widgetScale === 'number') {
      next.widgetScale = clampScale(patch.widgetScale);
      if (typeof patch.widgetSize !== 'string') {
        const matched = Object.keys(SIZE_PRESETS).find(
          (k) => Math.abs(SIZE_PRESETS[k] - next.widgetScale) < 0.015
        );
        next.widgetSize = matched || 'custom';
      }
    }
    if (typeof patch.avatarId === 'string' && VALID_AVATAR_ID.test(patch.avatarId)) {
      next.avatarId = patch.avatarId;
    }
    if (Array.isArray(patch.todos)) {
      next.todos = sanitizeTodos(patch.todos);
    }

    saveSettings(next);
    applyWidgetSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    return summary;
  });

  ipcMain.handle('chippu:select-log-destination', async (event, mode) => {
    const safeMode =
      mode === 'folder' ||
      mode === 'new-folder' ||
      mode === 'file' ||
      mode === 'default' ||
      mode === 'prompt'
        ? mode
        : 'prompt';
    const senderWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    return promptForLogDestination(senderWin, safeMode);
  });

  ipcMain.handle('chippu:write-log', async (_event, entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Invalid log entry payload.');
    }
    const status = entry.status === 'completed' ? 'completed' : 'abandoned';
    const plannedMinutes = Math.min(180, Math.max(1, Math.round(Number(entry.plannedMinutes) || 25)));
    const elapsedSeconds = Math.max(0, Math.floor(Number(entry.elapsedSeconds) || 0));
    const task = typeof entry.task === 'string' ? entry.task : '';

    let settings = loadSettings();
    if (!settings.logConfigured) {
      const prompted = await promptForLogDestination(mainWindow, 'prompt');
      settings = loadSettings();
      if (!prompted.updated && !settings.logConfigured) {
        settings = {
          ...settings,
          logPath: getDefaultLogPath(),
          logType: 'file',
          logConfigured: true,
        };
        saveSettings(settings);
      }
    }

    const result = appendLogEntry(settings.logPath, settings.logType, {
      status,
      plannedMinutes,
      elapsedSeconds,
      task,
      timestamp: new Date(),
    });
    broadcast('chippu:logs-changed', readLogEntries(settings.logPath, settings.logType));
    return { ok: true, filePath: result.filePath, line: result.line };
  });

  ipcMain.handle('chippu:get-logs', () => {
    const settings = loadSettings();
    return readLogEntries(settings.logPath, settings.logType);
  });

  ipcMain.handle('chippu:set-avatar', (_event, avatarId) => {
    if (typeof avatarId !== 'string' || !VALID_AVATAR_ID.test(avatarId)) {
      throw new Error('Invalid avatar id.');
    }
    const settings = loadSettings();
    const next = { ...settings, avatarId };
    saveSettings(next);
    const summary = summarizeSettings(next);
    broadcast('chippu:settings-changed', summary);
    return summary;
  });

  ipcMain.handle('chippu:open-workspace', () => {
    openWorkspaceWindow();
    return true;
  });

  ipcMain.handle('chippu:close-workspace', () => {
    if (workspaceWindow && !workspaceWindow.isDestroyed()) {
      workspaceWindow.close();
    }
    return true;
  });

  ipcMain.handle('chippu:focus-task', (_event, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chippu:focus-task', payload || {});
      mainWindow.show();
    }
    return true;
  });

  ipcMain.handle('chippu:quit', () => {
    stopHoverPolling();
    stopShake();
    if (workspaceWindow && !workspaceWindow.isDestroyed()) {
      workspaceWindow.close();
    }
    app.quit();
  });
}

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
