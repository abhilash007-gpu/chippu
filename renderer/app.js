'use strict';

(function () {
  const api = window.chippuAPI;

  const STATES = {
    SETUP: 'setup',
    TIMER: 'timer',
    ALARM: 'alarm',
    LOG: 'log',
  };

  const PIT_CX = 52;
  const PIT_CY = 52;
  const PIT_RADIUS = 48;
  const FLASH_COLOR_A = '#c38a42';
  const FLASH_COLOR_B = '#D9A97A';
  const FLASH_INTERVAL_MS = 220;
  const BEEP_INTERVAL_MS = 500;
  const BEEP_FREQUENCY_HZ = 880;
  const BEEP_DURATION_SEC = 0.11;

  // DOM references
  const appRoot = document.getElementById('app');
  const avatarLayer = document.getElementById('avatar-layer');
  const pitWedge = document.getElementById('pit-wedge');
  const pitFlash = document.getElementById('pit-flash');

  const views = {
    [STATES.SETUP]: document.getElementById('view-setup'),
    [STATES.TIMER]: document.getElementById('view-timer'),
    [STATES.ALARM]: document.getElementById('view-alarm'),
    [STATES.LOG]: document.getElementById('view-log'),
  };

  const minutesInput = document.getElementById('minutes-input');
  const taskInput = document.getElementById('task-input');
  const focusBubble = document.getElementById('focus-bubble');
  const bubbleTaskDisplay = document.getElementById('bubble-task-display');
  const startBtn = document.getElementById('start-btn');

  const timerDisplayEl = document.getElementById('timer-display');

  const alarmAckBtn = document.getElementById('alarm-ack-btn');

  const logStatusEl = document.getElementById('log-status');
  const logMetaEl = document.getElementById('log-meta');
  const logTaskEl = document.getElementById('log-task');
  const logBtn = document.getElementById('log-btn');
  const skipBtn = document.getElementById('skip-btn');

  const topControls = document.querySelector('.top-controls');
  const menuToggle = document.getElementById('menu-toggle');
  const topQuitBtn = document.getElementById('top-quit-btn');
  const picker = document.getElementById('picker');
  const pickerClose = document.getElementById('picker-close');
  const avatarGrid = document.getElementById('avatar-grid');
  const logDestLabel = document.getElementById('log-dest-label');
  const pickFolderBtn = document.getElementById('pick-folder-btn');
  const newFolderBtn = document.getElementById('new-folder-btn');
  const pickFileBtn = document.getElementById('pick-file-btn');
  const quitBtn = document.getElementById('quit-btn');

  // App state
  let currentState = STATES.SETUP;
  let activeAvatarId = 'octopus';
  let endChimeEnabled = true;
  let currentScale = 1.0;
  let plannedMinutes = 25;
  let plannedMs = 25 * 60 * 1000;
  let sessionTask = '';
  let startTimeMs = 0;
  let endTimeMs = 0;
  let lastSession = null;

  let rafId = null;
  let backupTickId = null;
  let flashTimerId = null;
  let flashToggle = false;
  let beepTimerId = null;
  let audioCtx = null;
  let busyLogging = false;
  let activeBlinkOverlay = null;
  let blinkController = null;

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, '0');
  }

  function formatMMSS(totalSeconds) {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${pad2(m)}:${pad2(s)}`;
  }

  function clampMinutes(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return 25;
    const val = parseInt(digits, 10);
    if (!Number.isFinite(val)) return 25;
    return Math.min(180, Math.max(1, val));
  }

  // Clockwise wedge starting at 12 o'clock representing elapsed fraction [0..1]
  function buildWedgePath(fraction) {
    const clamped = Math.max(0, Math.min(1, fraction));
    if (clamped <= 0) return '';
    if (clamped >= 0.9999) {
      return [
        `M ${PIT_CX} ${PIT_CY - PIT_RADIUS}`,
        `A ${PIT_RADIUS} ${PIT_RADIUS} 0 1 1 ${PIT_CX - 0.01} ${PIT_CY - PIT_RADIUS}`,
        'Z',
      ].join(' ');
    }
    const angleRad = clamped * Math.PI * 2 - Math.PI / 2;
    const endX = PIT_CX + PIT_RADIUS * Math.cos(angleRad);
    const endY = PIT_CY + PIT_RADIUS * Math.sin(angleRad);
    const largeArc = clamped > 0.5 ? 1 : 0;
    return [
      `M ${PIT_CX} ${PIT_CY}`,
      `L ${PIT_CX} ${PIT_CY - PIT_RADIUS}`,
      `A ${PIT_RADIUS} ${PIT_RADIUS} 0 ${largeArc} 1 ${endX.toFixed(2)} ${endY.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  function setWedgeProgress(fraction) {
    pitWedge.setAttribute('d', buildWedgePath(fraction));
  }

  function setView(state) {
    currentState = state;
    Object.keys(views).forEach((key) => {
      views[key].classList.toggle('active', key === state);
    });
  }

  function focusMinutesField() {
    window.requestAnimationFrame(() => {
      minutesInput.focus();
      minutesInput.select();
    });
  }

  function stopTimerLoops() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (backupTickId !== null) {
      clearInterval(backupTickId);
      backupTickId = null;
    }
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSquareBeep() {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(BEEP_FREQUENCY_HZ, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + BEEP_DURATION_SEC);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + BEEP_DURATION_SEC);
    } catch {
      // Ignore audio errors if device unavailable
    }
  }

  function stopAlarm() {
    if (flashTimerId !== null) {
      clearInterval(flashTimerId);
      flashTimerId = null;
    }
    if (beepTimerId !== null) {
      clearInterval(beepTimerId);
      beepTimerId = null;
    }
    pitFlash.setAttribute('fill', 'transparent');
  }

  function enterSetup() {
    stopTimerLoops();
    stopAlarm();
    lastSession = null;
    setWedgeProgress(0);
    taskInput.value = '';
    taskInput.hidden = false;
    bubbleTaskDisplay.hidden = true;
    focusBubble.classList.remove('is-hidden');
    minutesInput.value = String(plannedMinutes);
    setView(STATES.SETUP);
    focusMinutesField();
  }

  function enterLogPrompt(session) {
    stopTimerLoops();
    stopAlarm();
    lastSession = session;
    focusBubble.classList.add('is-hidden');
    setWedgeProgress(session.status === 'completed' ? 1 : Math.min(1, session.elapsedMs / session.plannedMs));
    logStatusEl.textContent = session.status === 'completed' ? 'COMPLETED' : 'ABANDONED';
    logMetaEl.textContent = `${session.plannedMinutes}m \u00b7 ${formatMMSS(session.elapsedSeconds)}`;
    logTaskEl.textContent = session.task.length > 0 ? session.task : '(no label)';
    setView(STATES.LOG);
  }

  function enterAlarm() {
    stopTimerLoops();
    focusBubble.classList.add('is-hidden');
    setWedgeProgress(1);
    setView(STATES.ALARM);

    // Flash entire pit between #c38a42 and #D9A97A every 220 ms
    flashToggle = true;
    pitFlash.setAttribute('fill', FLASH_COLOR_A);
    flashTimerId = setInterval(() => {
      flashToggle = !flashToggle;
      pitFlash.setAttribute('fill', flashToggle ? FLASH_COLOR_A : FLASH_COLOR_B);
    }, FLASH_INTERVAL_MS);

    // 880 Hz square-wave beep every 500 ms (when End chime is enabled)
    if (endChimeEnabled) {
      playSquareBeep();
      beepTimerId = setInterval(playSquareBeep, BEEP_INTERVAL_MS);
    }

    // Randomly shake window up to 7 px in both directions for 2 seconds
    if (api && typeof api.shakeWindow === 'function') {
      api.shakeWindow().catch(() => {});
    }
  }

  function updateTimerFrame() {
    if (currentState !== STATES.TIMER) return;
    const now = Date.now();
    const remainingMs = Math.max(0, endTimeMs - now);
    const elapsedMs = Math.min(plannedMs, Math.max(0, now - startTimeMs));

    const remainingSeconds = Math.ceil(remainingMs / 1000);
    timerDisplayEl.textContent = formatMMSS(remainingSeconds);
    setWedgeProgress(elapsedMs / plannedMs);

    if (remainingMs <= 0) {
      enterAlarm();
      return;
    }

    rafId = requestAnimationFrame(updateTimerFrame);
  }

  function startSession() {
    closePicker();
    ensureAudioContext();

    const mins = clampMinutes(minutesInput.value);
    plannedMinutes = mins;
    minutesInput.value = String(mins);
    plannedMs = mins * 60 * 1000;
    sessionTask = taskInput.value.trim().slice(0, 24);

    startTimeMs = Date.now();
    endTimeMs = startTimeMs + plannedMs;

    taskInput.hidden = true;
    if (sessionTask.length > 0) {
      bubbleTaskDisplay.textContent = sessionTask;
      bubbleTaskDisplay.hidden = false;
      focusBubble.classList.remove('is-hidden');
    } else {
      bubbleTaskDisplay.hidden = true;
      focusBubble.classList.add('is-hidden');
    }
    timerDisplayEl.textContent = formatMMSS(mins * 60);
    setWedgeProgress(0);
    setView(STATES.TIMER);
    if (blinkController) blinkController.blinkNow();

    stopTimerLoops();
    rafId = requestAnimationFrame(updateTimerFrame);
    // Backup wall-clock check when window is backgrounded or RAF throttled
    backupTickId = setInterval(() => {
      if (currentState !== STATES.TIMER) return;
      const now = Date.now();
      const remainingMs = Math.max(0, endTimeMs - now);
      const elapsedMs = Math.min(plannedMs, Math.max(0, now - startTimeMs));
      timerDisplayEl.textContent = formatMMSS(Math.ceil(remainingMs / 1000));
      setWedgeProgress(elapsedMs / plannedMs);
      if (remainingMs <= 0) {
        enterAlarm();
      }
    }, 250);
  }

  function abandonSession() {
    if (currentState !== STATES.TIMER) return;
    const now = Date.now();
    const elapsedMs = Math.min(plannedMs, Math.max(0, now - startTimeMs));
    const elapsedSeconds = Math.floor(elapsedMs / 1000);
    enterLogPrompt({
      status: 'abandoned',
      plannedMinutes,
      plannedMs,
      elapsedMs,
      elapsedSeconds,
      task: sessionTask,
    });
  }

  function acknowledgeAlarm() {
    if (currentState !== STATES.ALARM) return;
    enterLogPrompt({
      status: 'completed',
      plannedMinutes,
      plannedMs,
      elapsedMs: plannedMs,
      elapsedSeconds: plannedMinutes * 60,
      task: sessionTask,
    });
  }

  async function logSession() {
    if (currentState !== STATES.LOG || !lastSession || busyLogging) return;
    busyLogging = true;
    try {
      if (api && typeof api.writeLog === 'function') {
        await api.writeLog({
          status: lastSession.status,
          plannedMinutes: lastSession.plannedMinutes,
          elapsedSeconds: lastSession.elapsedSeconds,
          task: lastSession.task,
        });
      }
    } catch (err) {
      console.error('Failed to write Pomodoro log:', err);
    } finally {
      busyLogging = false;
      enterSetup();
    }
  }

  function skipSession() {
    if (currentState !== STATES.LOG) return;
    enterSetup();
  }

  // Avatar rendering & picker
  function renderAvatar(avatarId) {
    const list = window.CHIPPU_AVATARS || [];
    const chosen = list.find((a) => a.id === avatarId) || list[0];
    activeAvatarId = chosen ? chosen.id : 'octopus';
    avatarLayer.innerHTML = '';
    activeBlinkOverlay = null;

    if (!chosen || chosen.type === 'svg') {
      avatarLayer.appendChild(window.ChippuAvocado.createAvocadoSvg());
    } else {
      const img = document.createElement('img');
      img.className = 'avatar-img';
      img.src = chosen.src;
      img.alt = chosen.label;
      img.draggable = false;
      avatarLayer.appendChild(img);

      if (window.ChippuBlink && typeof window.ChippuBlink.createBlinkSvg === 'function') {
        const blinkSvg = window.ChippuBlink.createBlinkSvg(activeAvatarId);
        if (blinkSvg) {
          avatarLayer.appendChild(blinkSvg);
          activeBlinkOverlay = blinkSvg;
        }
      }
    }

    avatarGrid.querySelectorAll('.avatar-tile').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.avatarId === activeAvatarId);
    });
  }

  function buildAvatarGrid() {
    const list = window.CHIPPU_AVATARS || [];
    avatarGrid.innerHTML = '';
    list.forEach((avatar) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-tile';
      btn.dataset.avatarId = avatar.id;
      btn.title = avatar.label;
      btn.setAttribute('aria-label', avatar.label);

      if (avatar.type === 'svg') {
        const svg = window.ChippuAvocado.createAvocadoSvg();
        svg.setAttribute('width', '24');
        svg.setAttribute('height', '24');
        btn.appendChild(svg);
      } else {
        const img = document.createElement('img');
        img.src = avatar.src;
        img.alt = avatar.label;
        img.draggable = false;
        btn.appendChild(img);
      }

      btn.addEventListener('click', async () => {
        renderAvatar(avatar.id);
        if (api && typeof api.setAvatar === 'function') {
          try {
            await api.setAvatar(avatar.id);
          } catch {
            // Keep selected visually even if persistence fails
          }
        }
      });

      avatarGrid.appendChild(btn);
    });
  }

  function applySettings(settings) {
    if (!settings) return;
    if (typeof settings.endChime === 'boolean') {
      endChimeEnabled = settings.endChime;
    }
    if (typeof settings.widgetScale === 'number') {
      currentScale = settings.widgetScale;
      document.documentElement.style.zoom = String(settings.widgetScale);
    }
    if (settings.logLabel) {
      logDestLabel.textContent = settings.logLabel;
      logDestLabel.title = settings.logFile || settings.logPath || '';
    }
    if (settings.avatarId) {
      renderAvatar(settings.avatarId);
    }
  }

  async function refreshSettings() {
    if (!api || typeof api.getSettings !== 'function') return;
    try {
      const settings = await api.getSettings();
      applySettings(settings);
    } catch {
      // Ignore
    }
  }

  function openPicker() {
    picker.hidden = false;
    topControls.classList.add('picker-open');
    menuToggle.setAttribute('aria-expanded', 'true');
    refreshSettings();
  }

  function closePicker() {
    picker.hidden = true;
    topControls.classList.remove('picker-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    if (currentState === STATES.SETUP) {
      focusMinutesField();
    }
  }

  function togglePicker() {
    if (picker.hidden) {
      openPicker();
    } else {
      closePicker();
    }
  }

  // Input sanitization
  minutesInput.addEventListener('input', () => {
    const cleaned = minutesInput.value.replace(/\D+/g, '');
    if (minutesInput.value !== cleaned) {
      minutesInput.value = cleaned;
    }
  });

  minutesInput.addEventListener('blur', () => {
    const val = parseInt(minutesInput.value, 10);
    if (!Number.isFinite(val) || val < 1) {
      minutesInput.value = String(plannedMinutes);
    } else if (val > 180) {
      minutesInput.value = '180';
      plannedMinutes = 180;
    } else {
      plannedMinutes = val;
    }
  });

  // Button listeners
  startBtn.addEventListener('click', startSession);
  alarmAckBtn.addEventListener('click', acknowledgeAlarm);
  logBtn.addEventListener('click', logSession);
  skipBtn.addEventListener('click', skipSession);

  menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (api && typeof api.openWorkspace === 'function') {
      api.openWorkspace();
      return;
    }
    togglePicker();
  });

  pickerClose.addEventListener('click', closePicker);

  pickFolderBtn.addEventListener('click', async () => {
    if (!api || typeof api.selectLogDestination !== 'function') return;
    const res = await api.selectLogDestination('folder');
    if (res && res.settings) {
      applySettings(res.settings);
    }
  });

  newFolderBtn.addEventListener('click', async () => {
    if (!api || typeof api.selectLogDestination !== 'function') return;
    const res = await api.selectLogDestination('new-folder');
    if (res && res.settings) {
      applySettings(res.settings);
    }
  });

  pickFileBtn.addEventListener('click', async () => {
    if (!api || typeof api.selectLogDestination !== 'function') return;
    const res = await api.selectLogDestination('file');
    if (res && res.settings) {
      applySettings(res.settings);
    }
  });

  quitBtn.addEventListener('click', () => {
    if (api && typeof api.quit === 'function') {
      api.quit();
    }
  });

  topQuitBtn.addEventListener('click', () => {
    if (api && typeof api.quit === 'function') {
      api.quit();
    }
  });

  // Keyboard handling across all 4 states
  window.addEventListener('keydown', (e) => {
    if (!picker.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePicker();
      }
      return;
    }

    if (currentState === STATES.TIMER) {
      if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        abandonSession();
      }
      return;
    }

    if (currentState === STATES.SETUP) {
      if (e.key === 'Enter') {
        e.preventDefault();
        startSession();
      }
      return;
    }

    if (currentState === STATES.ALARM) {
      if (e.key === 'Enter') {
        e.preventDefault();
        acknowledgeAlarm();
      }
      return;
    }

    if (currentState === STATES.LOG) {
      if (e.key === 'Enter') {
        e.preventDefault();
        logSession();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        skipSession();
      }
    }
  });

  let hoverHideTimer = null;

  function setHovered(isHovered) {
    if (isHovered) {
      if (hoverHideTimer !== null) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = null;
      }
      appRoot.classList.add('is-hovered');
    } else if (hoverHideTimer === null) {
      hoverHideTimer = setTimeout(() => {
        hoverHideTimer = null;
        appRoot.classList.remove('is-hovered');
      }, 220);
    }
  }

  if (api && typeof api.onHoverChange === 'function') {
    api.onHoverChange(setHovered);
  }
  if (api && typeof api.onSettingsChanged === 'function') {
    api.onSettingsChanged(applySettings);
  }
  if (api && typeof api.onFocusTask === 'function') {
    api.onFocusTask((payload) => {
      if (!payload || currentState !== STATES.SETUP) return;
      if (typeof payload.minutes === 'number') {
        const clamped = Math.min(180, Math.max(1, Math.round(payload.minutes)));
        plannedMinutes = clamped;
        minutesInput.value = String(clamped);
      }
      if (typeof payload.task === 'string') {
        taskInput.value = payload.task.slice(0, 24);
      }
    });
  }

  // Ctrl + mouse wheel adjusts buddy size directly to any custom scale (65%-200%)
  window.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey || !api || typeof api.updateSettings !== 'function') return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const next = Math.round(Math.min(2.0, Math.max(0.65, currentScale + delta)) * 100) / 100;
      if (next !== currentScale) {
        currentScale = next;
        document.documentElement.style.zoom = String(next);
        api.updateSettings({ widgetScale: next });
      }
    },
    { passive: false }
  );
  appRoot.addEventListener('pointerenter', () => setHovered(true));
  appRoot.addEventListener('pointerleave', () => setHovered(false));
  appRoot.addEventListener('mousemove', () => setHovered(true));

  // Initialize
  buildAvatarGrid();
  renderAvatar('octopus');
  if (window.ChippuBlink && typeof window.ChippuBlink.startBlinkLoop === 'function') {
    blinkController = window.ChippuBlink.startBlinkLoop(() => activeBlinkOverlay);
  }
  enterSetup();
  refreshSettings();
})();
