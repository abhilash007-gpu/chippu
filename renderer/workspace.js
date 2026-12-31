'use strict';

(function () {
  const api = window.chippuAPI;
  const avatars = window.CHIPPU_AVATARS || [];

  const todoForm = document.getElementById('todo-form');
  const todoInput = document.getElementById('todo-input');
  const todoList = document.getElementById('todo-list');
  const todoCount = document.getElementById('todo-count');

  const logSearch = document.getElementById('log-search');
  const logDate = document.getElementById('log-date');
  const logList = document.getElementById('log-list');
  const logCount = document.getElementById('log-count');

  const optAlwaysOnTop = document.getElementById('opt-always-on-top');
  const optEndChime = document.getElementById('opt-end-chime');
  const wsLogPath = document.getElementById('ws-log-path');
  const wsChangeFile = document.getElementById('ws-change-file');
  const wsChangeFolder = document.getElementById('ws-change-folder');
  const wsNewFolder = document.getElementById('ws-new-folder');

  const modeFocusBtn = document.getElementById('mode-focus-btn');
  const modeBreakBtn = document.getElementById('mode-break-btn');
  const wsLogNowBtn = document.getElementById('ws-log-now-btn');
  const wsCollapseBtn = document.getElementById('ws-collapse-btn');
  const wsCloseX = document.getElementById('ws-close-x');

  const wsAvatarGrid = document.getElementById('ws-avatar-grid');
  const presetCount = document.getElementById('preset-count');
  const wsPreviewImg = document.getElementById('ws-preview-img');
  const wsBlinkSlot = document.getElementById('ws-blink-slot');
  const wsPreviewTask = document.getElementById('ws-preview-task');
  const wsPreviewMins = document.getElementById('ws-preview-mins');
  const wsReadyPill = document.getElementById('ws-ready-pill');
  const wsSizeSlider = document.getElementById('ws-size-slider');
  const wsSizeReadout = document.getElementById('ws-size-readout');

  let currentSettings = {
    avatarId: 'octopus',
    alwaysOnTop: true,
    endChime: true,
    widgetSize: 'medium',
    todos: [],
    logFile: '',
  };
  let allLogs = [];
  let activeMinutes = 25;
  let wsBlinkOverlay = null;

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  logDate.value = todayIso();

  function renderTodos() {
    const todos = currentSettings.todos || [];
    const done = todos.filter((t) => t.done).length;
    todoCount.textContent = `${done} / ${todos.length} done`;
    todoList.innerHTML = '';

    if (todos.length === 0) {
      const li = document.createElement('li');
      li.className = 'ws-empty';
      li.textContent = 'No tasks yet — add one above.';
      todoList.appendChild(li);
      return;
    }

    todos.forEach((todo) => {
      const li = document.createElement('li');
      li.className = 'ws-todo-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(todo.done);
      cb.addEventListener('change', async () => {
        const next = todos.map((t) => (t.id === todo.id ? { ...t, done: cb.checked } : t));
        await saveTodos(next);
      });

      const span = document.createElement('span');
      span.className = `ws-todo-text${todo.done ? ' done' : ''}`;
      span.textContent = todo.text;
      span.title = todo.text;

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'ws-mini-btn';
      focusBtn.textContent = 'Focus';
      focusBtn.addEventListener('click', () => {
        wsPreviewTask.textContent = todo.text.slice(0, 24);
        if (api && typeof api.focusTask === 'function') {
          api.focusTask({ task: todo.text.slice(0, 24), minutes: activeMinutes });
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ws-del-btn';
      delBtn.textContent = '×';
      delBtn.title = 'Remove task';
      delBtn.addEventListener('click', async () => {
        const next = todos.filter((t) => t.id !== todo.id);
        await saveTodos(next);
      });

      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(focusBtn);
      li.appendChild(delBtn);
      todoList.appendChild(li);
    });
  }

  async function saveTodos(nextTodos) {
    currentSettings.todos = nextTodos;
    renderTodos();
    if (api && typeof api.updateSettings === 'function') {
      await api.updateSettings({ todos: nextTodos });
    }
  }

  function renderLogs() {
    const query = logSearch.value.trim().toLowerCase();
    const dateFilter = logDate.value;

    const filtered = allLogs.filter((entry) => {
      if (dateFilter && entry.date !== dateFilter) return false;
      if (query && !`${entry.task} ${entry.status}`.toLowerCase().includes(query)) return false;
      return true;
    });

    logCount.textContent = `${filtered.length} saved`;
    logList.innerHTML = '';

    if (filtered.length === 0) {
      const li = document.createElement('li');
      li.className = 'ws-empty';
      li.textContent = 'No matching sessions logged.';
      logList.appendChild(li);
      return;
    }

    filtered.slice(0, 30).forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'ws-log-item';

      const taskEl = document.createElement('span');
      taskEl.className = 'ws-log-task';
      taskEl.textContent = entry.task || '(no label)';
      taskEl.title = `${entry.status} — ${entry.task || '(no label)'}`;

      const metaEl = document.createElement('span');
      metaEl.className = 'ws-log-meta';
      metaEl.textContent = `${entry.plannedMinutes}m · ${entry.time}`;

      li.appendChild(taskEl);
      li.appendChild(metaEl);
      logList.appendChild(li);
    });
  }

  function buildAvatarGrid() {
    presetCount.textContent = `${avatars.length} presets`;
    wsAvatarGrid.innerHTML = '';
    avatars.forEach((avatar) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ws-avatar-tile';
      btn.dataset.avatarId = avatar.id;
      btn.title = avatar.label;

      const img = document.createElement('img');
      img.src = avatar.src;
      img.alt = avatar.label;
      btn.appendChild(img);

      btn.addEventListener('click', async () => {
        if (api && typeof api.setAvatar === 'function') {
          await api.setAvatar(avatar.id);
        }
      });

      wsAvatarGrid.appendChild(btn);
    });
  }

  function applySettings(s) {
    if (!s) return;
    currentSettings = s;
    optAlwaysOnTop.checked = Boolean(s.alwaysOnTop);
    optEndChime.checked = Boolean(s.endChime);
    wsLogPath.textContent = s.logFile || s.logPath || 'pomodoro-log.md';
    wsLogPath.title = s.logFile || s.logPath || '';

    const chosen = avatars.find((a) => a.id === s.avatarId) || avatars[0];
    if (chosen) {
      wsPreviewImg.src = chosen.src;
      wsBlinkSlot.innerHTML = '';
      wsBlinkOverlay = null;
      if (window.ChippuBlink && typeof window.ChippuBlink.createBlinkSvg === 'function') {
        const svg = window.ChippuBlink.createBlinkSvg(chosen.id);
        if (svg) {
          svg.classList.remove('blink-buddy-240');
          wsBlinkSlot.appendChild(svg);
          wsBlinkOverlay = svg;
        }
      }
    }

    wsAvatarGrid.querySelectorAll('.ws-avatar-tile').forEach((el) => {
      el.classList.toggle('selected', el.dataset.avatarId === s.avatarId);
    });

    const scale = typeof s.widgetScale === 'number' ? s.widgetScale : 1.0;
    const pct = Math.round(scale * 100);
    if (wsSizeSlider) wsSizeSlider.value = String(pct);
    if (wsSizeReadout) {
      const w = Math.round(266 * scale);
      const h = Math.round(348 * scale);
      wsSizeReadout.textContent = `${pct}% (${w}×${h})`;
    }

    document.querySelectorAll('.ws-size-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.size === s.widgetSize);
    });

    renderTodos();
  }

  function setMode(mins) {
    activeMinutes = mins;
    modeFocusBtn.classList.toggle('active', mins === 25);
    modeBreakBtn.classList.toggle('active', mins === 5);
    wsPreviewMins.textContent = String(mins);
    wsReadyPill.textContent = `Ready · ${mins}m`;
    if (api && typeof api.focusTask === 'function') {
      api.focusTask({ minutes: mins });
    }
  }

  todoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = todoInput.value.trim().slice(0, 48);
    if (!text) return;
    todoInput.value = '';
    const next = [
      { id: `t_${Date.now()}`, text, done: false },
      ...(currentSettings.todos || []),
    ];
    await saveTodos(next);
  });

  logSearch.addEventListener('input', renderLogs);
  logDate.addEventListener('change', renderLogs);

  optAlwaysOnTop.addEventListener('change', async () => {
    if (api && typeof api.updateSettings === 'function') {
      await api.updateSettings({ alwaysOnTop: optAlwaysOnTop.checked });
    }
  });

  optEndChime.addEventListener('change', async () => {
    if (api && typeof api.updateSettings === 'function') {
      await api.updateSettings({ endChime: optEndChime.checked });
    }
  });

  wsChangeFile.addEventListener('click', () => api && api.selectLogDestination('file'));
  wsChangeFolder.addEventListener('click', () => api && api.selectLogDestination('folder'));
  wsNewFolder.addEventListener('click', () => api && api.selectLogDestination('new-folder'));

  if (wsSizeSlider) {
    wsSizeSlider.addEventListener('input', () => {
      const pct = Number(wsSizeSlider.value);
      const scale = Math.round(pct) / 100;
      if (wsSizeReadout) {
        wsSizeReadout.textContent = `${pct}% (${Math.round(266 * scale)}×${Math.round(348 * scale)})`;
      }
      if (api && typeof api.updateSettings === 'function') {
        api.updateSettings({ widgetScale: scale });
      }
    });
  }

  document.querySelectorAll('.ws-size-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const scale = Number(btn.dataset.scale || 1.0);
      if (api && typeof api.updateSettings === 'function') {
        await api.updateSettings({ widgetSize: btn.dataset.size, widgetScale: scale });
      }
    });
  });

  modeFocusBtn.addEventListener('click', () => setMode(25));
  modeBreakBtn.addEventListener('click', () => setMode(5));

  wsLogNowBtn.addEventListener('click', async () => {
    const task = wsPreviewTask.textContent === 'Name your focus' ? '' : wsPreviewTask.textContent;
    if (api && typeof api.writeLog === 'function') {
      await api.writeLog({
        status: 'completed',
        plannedMinutes: activeMinutes,
        elapsedSeconds: activeMinutes * 60,
        task,
      });
    }
  });

  wsCollapseBtn.addEventListener('click', () => api && api.closeWorkspace());
  wsCloseX.addEventListener('click', () => api && api.closeWorkspace());

  if (api) {
    api.onSettingsChanged(applySettings);
    api.onLogsChanged((logs) => {
      allLogs = Array.isArray(logs) ? logs : [];
      renderLogs();
    });
  }

  async function init() {
    buildAvatarGrid();
    if (window.ChippuBlink && typeof window.ChippuBlink.startBlinkLoop === 'function') {
      window.ChippuBlink.startBlinkLoop(() => wsBlinkOverlay);
    }
    if (!api) return;
    const [settings, logs] = await Promise.all([api.getSettings(), api.getLogs()]);
    applySettings(settings);
    allLogs = Array.isArray(logs) ? logs : [];
    renderLogs();
  }

  init();
})();
