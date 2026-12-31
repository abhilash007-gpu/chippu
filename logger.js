'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_LOG_FILENAME = 'pomodoro-log.md';

function pad2(value) {
  return String(Math.floor(value)).padStart(2, '0');
}

function formatDateTime(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatElapsed(elapsedSeconds) {
  const safe = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

function sanitizeTask(task) {
  if (typeof task !== 'string') return '';
  return task.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
}

function formatLogLine({ status, plannedMinutes, elapsedSeconds, task, timestamp }) {
  const isCompleted = status === 'completed';
  const checkbox = isCompleted ? '[x]' : '[ ]';
  const outcome = isCompleted ? 'completed' : 'abandoned';
  const planned = Math.min(180, Math.max(1, Math.round(Number(plannedMinutes) || 25)));
  const dateStr = formatDateTime(timestamp || new Date());
  const elapsedStr = formatElapsed(elapsedSeconds);
  const cleanTask = sanitizeTask(task);

  if (cleanTask.length > 0) {
    return `- ${checkbox} ${dateStr} \u2014 ${planned} min planned, ${elapsedStr} elapsed \u2014 "${cleanTask}" \u2014 ${outcome}`;
  }
  return `- ${checkbox} ${dateStr} \u2014 ${planned} min planned, ${elapsedStr} elapsed \u2014 ${outcome}`;
}

function resolveLogFilePath(destinationPath, destinationType) {
  if (!destinationPath || typeof destinationPath !== 'string') {
    throw new Error('Log destination path is required.');
  }
  const normalized = path.resolve(destinationPath);
  if (destinationType === 'folder') {
    return path.join(normalized, DEFAULT_LOG_FILENAME);
  }
  if (destinationType === 'file') {
    return normalized;
  }
  try {
    if (fs.existsSync(normalized) && fs.statSync(normalized).isDirectory()) {
      return path.join(normalized, DEFAULT_LOG_FILENAME);
    }
  } catch {
    // Fall through to extension heuristic when path does not exist yet
  }
  const ext = path.extname(normalized).toLowerCase();
  if (ext === '.md' || ext === '.markdown' || ext === '.txt') {
    return normalized;
  }
  return path.join(normalized, DEFAULT_LOG_FILENAME);
}

function appendLogEntry(destinationPath, destinationType, entry) {
  const filePath = resolveLogFilePath(destinationPath, destinationType);
  const dirPath = path.dirname(filePath);
  fs.mkdirSync(dirPath, { recursive: true });

  const line = formatLogLine(entry);
  let prefix = '';
  if (fs.existsSync(filePath)) {
    const stat = fs.statSync(filePath);
    if (stat.size > 0) {
      const fd = fs.openSync(filePath, 'r');
      try {
        const buf = Buffer.alloc(1);
        fs.readSync(fd, buf, 0, 1, stat.size - 1);
        if (buf[0] !== 0x0a) {
          prefix = '\n';
        }
      } finally {
        fs.closeSync(fd);
      }
    }
  }

  fs.appendFileSync(filePath, `${prefix}${line}\n`, 'utf8');
  return { filePath, line };
}

function readLogEntries(destinationPath, destinationType) {
  const filePath = resolveLogFilePath(destinationPath, destinationType);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const entries = [];
  const pattern = /^- \[(x| )\] (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) \u2014 (\d+) min planned, (\d{2}:\d{2}) elapsed (?:\u2014 "(.*?)" )?\u2014 (completed|abandoned)$/;

  for (const line of lines) {
    const m = line.match(pattern);
    if (!m) continue;
    entries.push({
      completed: m[1] === 'x',
      date: m[2],
      time: m[3],
      plannedMinutes: Number(m[4]),
      elapsed: m[5],
      task: m[6] || '',
      status: m[7],
    });
  }
  return entries.reverse();
}

module.exports = {
  DEFAULT_LOG_FILENAME,
  formatDateTime,
  formatElapsed,
  sanitizeTask,
  formatLogLine,
  resolveLogFilePath,
  appendLogEntry,
  readLogEntries,
};
