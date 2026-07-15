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

test('exactly 5 checkbox items do NOT collapse (boundary)', () => {
  const five = Array.from({ length: 5 }, (_, i) => cb(i, '/a/plan.md', false));
  const cards = collapseItems(five);
  expect(cards).toHaveLength(5);
  expect(cards.every((c) => c.collapsed === false)).toBe(true);
});

test('exactly 6 checkbox items DO collapse (boundary)', () => {
  const six = Array.from({ length: 6 }, (_, i) => cb(i, '/a/plan.md', i < 2));
  const cards = collapseItems(six);
  const collapsed = cards.find((c) => c.collapsed);
  expect(collapsed).toBeTruthy();
  expect(collapsed.itemCount).toBe(6);
  expect(cards).toHaveLength(1);
});

test('collapsed card shape is exact', () => {
  const seven = Array.from({ length: 7 }, (_, i) => cb(i, '/a/plan.md', i < 3));
  const cards = collapseItems(seven);
  const collapsed = cards.find((c) => c.collapsed);

  expect(collapsed.collapsed).toBe(true);
  expect(collapsed.heading).toBe(null);
  expect(collapsed.severity).toBe('none');
  expect(collapsed.dueDate).toBe(null);
  expect(collapsed.checked).toBe(null);
  expect(Array.isArray(collapsed.items)).toBe(true);
  expect(collapsed.items).toHaveLength(7);
  expect(collapsed.title).toMatch(/— 7 steps$/);
});

test('collapsed card id is stable (deterministic)', () => {
  const input = Array.from({ length: 7 }, (_, i) => cb(i, '/a/plan.md', false));
  const cards1 = collapseItems(input);
  const cards2 = collapseItems(input);

  const collapsed1 = cards1.find((c) => c.collapsed);
  const collapsed2 = cards2.find((c) => c.collapsed);

  expect(collapsed1.id).toBe(collapsed2.id);
});
