const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-state-'));

const { getAdapter, ADAPTERS, getSkillSessions } = require('./registry');
const { saveConfig } = require('../state/config');
const claude = require('./claude');
const codex = require('./codex');

test('getAdapter falls back to claude for unknown id', () => {
  expect(getAdapter('unknown-xyz').id).toBe('claude');
});

test('all adapters have required shape', () => {
  for (const a of ADAPTERS) {
    expect(typeof a.id).toBe('string');
    expect(typeof a.detect).toBe('function');
    expect(typeof a.parseSessions).toBe('function');
    expect(typeof a.capabilities).toBe('object');
  }
});

test('ADAPTERS has exactly 3 entries: claude, codex, gemini', () => {
  expect(ADAPTERS.map((a) => a.id)).toEqual(['claude', 'codex', 'gemini']);
});

// Codex/Gemini sessions carry no skill invocations, so the Skills screen must
// keep reading Claude's sessions or the constellation loses every edge.
test('getSkillSessions falls back to claude when the active agent records no skills', async () => {
  const claudeSessions = jest.spyOn(claude, 'parseSessions').mockResolvedValue([{ skills: { a: 1, b: 1 } }]);
  const codexSessions = jest.spyOn(codex, 'parseSessions').mockResolvedValue([{ skills: {} }]);

  saveConfig({ agent: 'codex' });
  await expect(getSkillSessions()).resolves.toEqual([{ skills: { a: 1, b: 1 } }]);
  expect(codexSessions).not.toHaveBeenCalled();

  saveConfig({ agent: 'claude' });
  await expect(getSkillSessions()).resolves.toEqual([{ skills: { a: 1, b: 1 } }]);
  expect(claudeSessions).toHaveBeenCalledTimes(2);

  claudeSessions.mockRestore();
  codexSessions.mockRestore();
});
