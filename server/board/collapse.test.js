const { collapseItems } = require('./collapse');

function cb(id, file, checked) {
  return { id, title: 't' + id, project: 'P', sourceFile: file, heading: null, severity: 'none', dueDate: null, checked, kind: 'checkbox' };
}

test('collapses >5 checkbox items from one file, keeps severity items individual', () => {
  const many = Array.from({ length: 7 }, (_, i) => cb(i, '/a/plan.md', i < 2));
  const sev = { id: 'x', title: 'blocker', project: 'P', sourceFile: '/a/mem.md', heading: null, severity: 'blocker', dueDate: null, checked: null, kind: 'severity' };
  const cards = collapseItems([...many, sev]);

  const collapsed = cards.find((c) => c.collapsed);
  expect(collapsed).toBeTruthy();
  expect(collapsed.itemCount).toBe(7);
  expect(collapsed.doneCount).toBe(2);
  expect(collapsed.title).toContain('plan.md');
  expect(cards.some((c) => c.id === 'x' && !c.collapsed)).toBe(true);
});

test('does not collapse when a file has 5 or fewer checkbox items', () => {
  const few = Array.from({ length: 4 }, (_, i) => cb(i, '/a/plan.md', false));
  const cards = collapseItems(few);
  expect(cards.every((c) => !c.collapsed)).toBe(true);
  expect(cards).toHaveLength(4);
});
