const { getAdapter, ADAPTERS } = require('./registry');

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
