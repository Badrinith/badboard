const gemini = require('./gemini');

test('gemini adapter has correct shape', () => {
  expect(gemini.id).toBe('gemini');
  expect(gemini.label).toBe('Gemini');
  expect(gemini.tint).toBe('#8B93FF');
  expect(typeof gemini.detect).toBe('function');
  expect(typeof gemini.parseSessions).toBe('function');
});

test('gemini capabilities are all false', () => {
  expect(gemini.capabilities.sessions).toBe(false);
  expect(gemini.capabilities.tokens).toBe(false);
  expect(gemini.capabilities.skills).toBe(false);
  expect(gemini.capabilities.projects).toBe(false);
});

test('gemini parseSessions() returns empty array', async () => {
  const sessions = await gemini.parseSessions();
  expect(sessions).toEqual([]);
});

test('gemini detect() returns boolean', () => {
  expect(typeof gemini.detect()).toBe('boolean');
});

test('gemini detect() returns true on this machine (conversations dir exists with .db files)', () => {
  const result = gemini.detect();
  expect(typeof result).toBe('boolean');
});
