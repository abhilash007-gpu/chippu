'use strict';

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const {
  DEFAULT_LOG_FILENAME,
  appendLogEntry,
  resolveLogFilePath,
} = require('./logger');

const WINDOW_WIDTH = 266;
const WINDOW_HEIGHT = 322;
const SHAKE_DURATION_MS = 2000;
const SHAKE_INTERVAL_MS = 40;
const SHAKE_MAX_OFFSET_PX = 7;

const VALID_AVATAR_ID = /^[a-z0-9_]{1,32}$/;

let mainWindow = null;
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

function loadSettings() {
  const settingsPath = getSettingsPath();
  const fallback = {
    logPath: getDefaultLogPath(),
    logType: 'file',
    logConfigured: false,
    avatarId: 'avocado',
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
        : 'avocado';
    return {
      logPath,
      logType,
      logConfigured: Boolean(raw.logConfigured),
      avatarId,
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
  };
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
  const settings = loadSettings();
  const defaultPath = settings.logPath || getDefaultLogPath();

  let chosenMode = mode;
  if (!chosenMode || chosenMode === 'prompt') {
    const choice = await dialog.showMessageBox(parentWindow, {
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
    return { updated: true, settings: summarizeSettings(next) };
  }

  if (chosenMode === 'new-folder') {
    const res = await dialog.showSaveDialog(parentWindow, {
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
    return { updated: true, settings: summarizeSettings(next) };
  }

  if (chosenMode === 'folder') {
    const res = await dialog.showOpenDialog(parentWindow, {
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
    return { updated: true, settings: summarizeSettings(next) };
  }

  if (chosenMode === 'file') {
    const res = await dialog.showSaveDialog(parentWindow, {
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
    return { updated: true, settings: summarizeSettings(next) };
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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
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
    alwaysOnTop: true,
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
  mainWindow.setAlwaysOnTop(true, 'floating');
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
    const settings = loadSettings();
    if (!settings.logConfigured) {
      await promptForLogDestination(mainWindow, 'prompt');
    }
  });

  mainWindow.on('closed', () => {
    stopHoverPolling();
    stopShake();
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

  ipcMain.handle('chippu:select-log-destination', async (_event, mode) => {
    const safeMode =
      mode === 'folder' ||
      mode === 'new-folder' ||
      mode === 'file' ||
      mode === 'default' ||
      mode === 'prompt'
        ? mode
        : 'prompt';
    return promptForLogDestination(mainWindow, safeMode);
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
        // Persist default so future logs always have a destination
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
    return { ok: true, filePath: result.filePath, line: result.line };
  });

  ipcMain.handle('chippu:set-avatar', (_event, avatarId) => {
    if (typeof avatarId !== 'string' || !VALID_AVATAR_ID.test(avatarId)) {
      throw new Error('Invalid avatar id.');
    }
    const settings = loadSettings();
    const next = { ...settings, avatarId };
    saveSettings(next);
    return summarizeSettings(next);
  });

  ipcMain.handle('chippu:quit', () => {
    stopShake();
    app.quit();
  });
}

// Required for reliable transparent windows on Linux X11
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
