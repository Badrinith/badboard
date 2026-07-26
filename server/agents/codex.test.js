const path = require('path');
const { parseCodexSession } = require('./codex');
const codex = require('./codex');

const FIXTURE = path.join(__dirname, '__fixtures__/codex-session.jsonl');

test('parseCodexSession returns correct id and startTime', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.id).toBe('test-session-1');
  expect(session.startTime).toBe('2026-07-15T10:00:00.000Z');
});

test('parseCodexSession uses last token_count (cumulative) and buckets tokens', () => {
  const session = parseCodexSession(FIXTURE);
  // Last event: input_tokens 5000 (incl. 800 cached), output 578, cache_write 100.
  expect(session.tokens.output).toBe(578);
  expect(session.tokens.input).toBe(4200); // 5000 - 800 cached
  expect(session.tokens.cacheRead).toBe(800);
  expect(session.tokens.cacheCreation).toBe(100);
  expect(session.models.codex.output).toBe(578);
});

test('parseCodexSession returns correct session shape', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.durationMs).toBe(0);
  expect(session.filePaths).toEqual([]);
  expect(session.skills).toEqual({});
});

test('parseCodexSession extracts real OpenAI usage from rate_limits', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.usage).toEqual({
    percent: 6, // round(6.4) from the last event
    windowMinutes: 10080,
    resetsAt: 1790000000,
    label: 'weekly',
  });
});

test('getUsage returns the newest session usage window', async () => {
  const usage = await codex.getUsage();
  // Depends on real ~/.codex data; when present it must be a valid window.
  if (usage) {
    expect(typeof usage.percent).toBe('number');
    expect(usage.percent).toBeGreaterThanOrEqual(0);
    expect(typeof usage.label).toBe('string');
  } else {
    expect(usage).toBeNull();
  }
});

test('parseCodexSession returns null for file with no session_meta', () => {
  const fs = require('fs');
  const os = require('os');
  const tmpFile = require('path').join(os.tmpdir(), `no-meta-${process.pid}.jsonl`);
  fs.writeFileSync(tmpFile, '{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"total_tokens":100}}}}\n');
  try {
    expect(parseCodexSession(tmpFile)).toBeNull();
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('codex adapter has correct shape', () => {
  expect(codex.id).toBe('codex');
  expect(codex.tint).toBe('#5EE6A8');
  expect(codex.capabilities.sessions).toBe(true);
  expect(codex.capabilities.skills).toBe(false);
  expect(codex.capabilities.projects).toBe(false);
});

test('codex detect() returns boolean', () => {
  expect(typeof codex.detect()).toBe('boolean');
});

test('codex parseSessions() returns array', async () => {
  const sessions = await codex.parseSessions();
  expect(Array.isArray(sessions)).toBe(true);
});
