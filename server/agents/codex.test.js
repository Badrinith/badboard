const path = require('path');
const { parseCodexSession } = require('./codex');
const codex = require('./codex');

const FIXTURE = path.join(__dirname, '__fixtures__/codex-session.jsonl');

test('parseCodexSession returns correct id and startTime', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.id).toBe('test-session-1');
  expect(session.startTime).toBe('2026-07-15T10:00:00.000Z');
});

test('parseCodexSession uses last token_count (cumulative)', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.tokens.output).toBe(5678);
  expect(session.models.codex.output).toBe(5678);
});

test('parseCodexSession returns correct session shape', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.durationMs).toBe(0);
  expect(session.filePaths).toEqual([]);
  expect(session.skills).toEqual({});
  expect(session.tokens.input).toBe(0);
  expect(session.tokens.cacheCreation).toBe(0);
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
