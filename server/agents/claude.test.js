const claude = require('./claude');

test('claude adapter has correct shape', () => {
  expect(claude.id).toBe('claude');
  expect(claude.label).toBe('Claude');
  expect(claude.tint).toBe('#F5B33F');
  expect(typeof claude.detect).toBe('function');
  expect(typeof claude.parseSessions).toBe('function');
  expect(claude.capabilities.sessions).toBe(true);
  expect(claude.capabilities.skills).toBe(true);
});

test('claude detect() returns boolean', () => {
  expect(typeof claude.detect()).toBe('boolean');
});
