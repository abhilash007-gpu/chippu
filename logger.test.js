'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  formatLogLine,
  formatElapsed,
  resolveLogFilePath,
  appendLogEntry,
  readLogEntries,
} = require('./logger');

test('formatElapsed formats MM:SS cleanly', () => {
  assert.equal(formatElapsed(0), '00:00');
  assert.equal(formatElapsed(5), '00:05');
  assert.equal(formatElapsed(65), '01:05');
  assert.equal(formatElapsed(1500), '25:00');
  assert.equal(formatElapsed(10800), '180:00');
});

test('formatLogLine formats completed entry with task', () => {
  const ts = new Date(2026, 11, 27, 9, 5, 0);
  const line = formatLogLine({
    status: 'completed',
    plannedMinutes: 25,
    elapsedSeconds: 1500,
    task: 'deep work',
    timestamp: ts,
  });
  assert.equal(
    line,
    '- [x] 2026-12-27 09:05 \u2014 25 min planned, 25:00 elapsed \u2014 "deep work" \u2014 completed'
  );
});

test('formatLogLine formats abandoned entry without task', () => {
  const ts = new Date(2026, 0, 2, 14, 30, 0);
  const line = formatLogLine({
    status: 'abandoned',
    plannedMinutes: 45,
    elapsedSeconds: 612,
    task: '   ',
    timestamp: ts,
  });
  assert.equal(
    line,
    '- [ ] 2026-01-02 14:30 \u2014 45 min planned, 10:12 elapsed \u2014 abandoned'
  );
});

test('resolveLogFilePath handles file and folder destinations', () => {
  const folder = path.join(os.tmpdir(), 'obsidian-vault');
  assert.equal(
    resolveLogFilePath(folder, 'folder'),
    path.join(path.resolve(folder), 'pomodoro-log.md')
  );
  const file = path.join(folder, 'daily', 'focus.md');
  assert.equal(resolveLogFilePath(file, 'file'), path.resolve(file));
});

test('appendLogEntry creates missing directory/file and appends without overwriting', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'chippu-test-'));
  try {
    const targetDir = path.join(tmpBase, 'vault', 'nested');
    const first = appendLogEntry(targetDir, 'folder', {
      status: 'completed',
      plannedMinutes: 25,
      elapsedSeconds: 1500,
      task: 'write docs',
      timestamp: new Date(2026, 5, 1, 10, 0, 0),
    });
    assert.ok(fs.existsSync(first.filePath));

    // Overwrite without trailing newline to verify safe newline insertion
    fs.writeFileSync(first.filePath, '# My Vault Log', 'utf8');

    const second = appendLogEntry(first.filePath, 'file', {
      status: 'abandoned',
      plannedMinutes: 30,
      elapsedSeconds: 90,
      task: '',
      timestamp: new Date(2026, 5, 1, 11, 15, 0),
    });

    const content = fs.readFileSync(second.filePath, 'utf8');
    assert.equal(
      content,
      '# My Vault Log\n- [ ] 2026-06-01 11:15 \u2014 30 min planned, 01:30 elapsed \u2014 abandoned\n'
    );

    const parsed = readLogEntries(second.filePath, 'file');
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].date, '2026-06-01');
    assert.equal(parsed[0].time, '11:15');
    assert.equal(parsed[0].plannedMinutes, 30);
    assert.equal(parsed[0].status, 'abandoned');
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
