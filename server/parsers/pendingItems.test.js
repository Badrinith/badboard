const fs = require('fs');
const path = require('path');
const { severityFor, parseDueDate, extractPendingItems } = require('./pendingItems');

test('severityFor reads emoji then keywords', () => {
  expect(severityFor('🔴 signing')).toBe('blocker');
  expect(severityFor('🟡 assets')).toBe('medium');
  expect(severityFor('Remaining: port GPS')).toBe('high');
  expect(severityFor('just a note')).toBe('none');
});

test('parseDueDate handles ISO and month-name forms', () => {
  expect(parseDueDate('due 2026-08-31 something', 2026)).toBe('2026-08-31');
  expect(parseDueDate('bump before Aug 31 2026', 2026)).toBe('2026-08-31');
  expect(parseDueDate('by Aug 31', 2026)).toBe('2026-08-31');
  expect(parseDueDate('no date here', 2026)).toBeNull();
});

test('extractPendingItems pulls severity items and checkbox items', () => {
  const file = path.join(__dirname, '__fixtures__', 'memory-sample.md');
  const items = extractPendingItems(fs.readFileSync(file, 'utf8'), file, 'KidDrop');
  const signing = items.find((i) => i.title.includes('signing config'));
  expect(signing.severity).toBe('blocker');
  expect(signing.kind).toBe('severity');
  expect(signing.checked).toBeNull();
  const sdk = items.find((i) => i.title.includes('targetSdk'));
  expect(sdk.dueDate).toBe('2026-08-31');
});

test('extractPendingItems reads checkboxes with checked state and heading', () => {
  const file = path.join(__dirname, '__fixtures__', 'plan-sample.md');
  const items = extractPendingItems(fs.readFileSync(file, 'utf8'), file, 'Dash');
  const wire = items.find((i) => i.title === 'Wire the router');
  expect(wire.kind).toBe('checkbox');
  expect(wire.checked).toBe(false);
  expect(wire.heading).toBe('Task 1');
  const scaffold = items.find((i) => i.title === 'Scaffold backend');
  expect(scaffold.checked).toBe(true);
});
