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

test('parseDueDate returns the latest date when a line mentions several', () => {
  expect(parseDueDate('target API 35 as of Aug 31 2025, moving to API 36 on Aug 31 2026', 2026)).toBe('2026-08-31');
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

test('item ids are unique per heading when titles match', () => {
  const markdown = `## Heading A
- [ ] Deploy the app

## Heading B
- [ ] Deploy the app`;

  const items = extractPendingItems(markdown, '/test/file.md', 'Test');
  expect(items).toHaveLength(2);
  const item1 = items.find((i) => i.heading === 'Heading A');
  const item2 = items.find((i) => i.heading === 'Heading B');
  expect(item1).toBeDefined();
  expect(item2).toBeDefined();
  expect(item1.title).toBe(item2.title); // titles are identical
  expect(item1.id).not.toBe(item2.id); // but ids must differ
});
