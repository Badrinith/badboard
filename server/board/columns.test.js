const { autoColumn, applyOverrides } = require('./columns');

const NOW = new Date('2026-07-15T00:00:00Z').getTime();

test('autoColumn routes by checked, severity, and due date', () => {
  expect(autoColumn({ checked: true, collapsed: false, severity: 'none', dueDate: null }, NOW)).toBe('done');
  expect(autoColumn({ checked: null, collapsed: false, severity: 'blocker', dueDate: null }, NOW)).toBe('next');
  expect(autoColumn({ checked: false, collapsed: false, severity: 'none', dueDate: '2026-08-01' }, NOW)).toBe('next');
  expect(autoColumn({ checked: false, collapsed: false, severity: 'none', dueDate: '2027-01-01' }, NOW)).toBe('backlog');
  expect(autoColumn({ collapsed: true, itemCount: 3, doneCount: 3 }, NOW)).toBe('done');
  expect(autoColumn({ collapsed: true, itemCount: 3, doneCount: 1, severity: 'none', dueDate: null }, NOW)).toBe('backlog');
});

test('applyOverrides moves, dismisses, and buckets into four columns', () => {
  const cards = [
    { id: 'a', checked: null, collapsed: false, severity: 'blocker', dueDate: null },
    { id: 'b', checked: false, collapsed: false, severity: 'none', dueDate: null },
    { id: 'c', checked: true, collapsed: false, severity: 'none', dueDate: null },
  ];
  const result = applyOverrides(cards, { columns: { b: 'inprogress' }, dismissed: ['c'] }, NOW);
  expect(result.columns.next.map((x) => x.id)).toEqual(['a']);
  expect(result.columns.inprogress.map((x) => x.id)).toEqual(['b']);
  expect(result.columns.done).toEqual([]);
  expect(result.dismissed).toEqual(['c']);
});
