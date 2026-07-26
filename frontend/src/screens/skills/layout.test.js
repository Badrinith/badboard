import { test, expect } from 'vitest';
import { colorForFamily, radiusFor, computeLayout, ringPlan, ringRadii, shortName } from './layout';

test('shortName strips the colon prefix and everything before it', () => {
  expect(shortName('superpowers:brainstorming')).toBe('brainstorming');
});

test('shortName returns the id unchanged if there is no colon', () => {
  expect(shortName('init')).toBe('init');
});

test('colorForFamily is deterministic for the same family name', () => {
  expect(colorForFamily('superpowers')).toBe(colorForFamily('superpowers'));
});

test('colorForFamily can differ across distinct family names', () => {
  const families = ['superpowers', 'anthropic-skills', 'product-management', 'personal'];
  const colors = new Set(families.map((f) => colorForFamily(f, families)));
  expect(colors.size).toBeGreaterThan(1);
});

test('colorForFamily assigns every family in a short list its own color', () => {
  const families = ['superpowers', 'anthropic-skills', 'product-management', 'personal'];
  const colors = new Set(families.map((f) => colorForFamily(f, families)));
  expect(colors.size).toBe(families.length);
});

test('colorForFamily falls back to a hashed color when no family list is given', () => {
  expect(colorForFamily('superpowers')).toBe(colorForFamily('superpowers'));
  const colors = new Set(['superpowers', 'anthropic-skills', 'product-management', 'personal'].map((f) => colorForFamily(f)));
  expect(colors.size).toBeGreaterThan(1);
});

test('radiusFor grows with usage but stays clamped between 1.6 and 4', () => {
  expect(radiusFor(0)).toBeCloseTo(1.6);
  expect(radiusFor(1)).toBeCloseTo(2.02);
  expect(radiusFor(100)).toBe(4);
});

test('radiusFor clamps negative usage to the minimum radius', () => {
  expect(radiusFor(-10)).toBe(1.6);
  expect(radiusFor(-100)).toBe(1.6);
});

test('computeLayout places a single skill at the map center', () => {
  const nodes = computeLayout([{ id: 'solo', family: 'personal', usageCount: 2 }]);
  expect(nodes).toEqual([
    {
      id: 'solo', family: 'personal', ring: 0, ringR: 0, angle: 0, x: 50, y: 50,
      r: radiusFor(2), color: colorForFamily('personal', ['personal']),
    },
  ]);
});

test('ringPlan spreads nodes over enough rings and accounts for every node', () => {
  for (const n of [2, 5, 12, 26, 48, 90]) {
    const plan = ringPlan(n);
    expect(plan.reduce((a, b) => a + b, 0)).toBe(n);
    expect(plan.every((c) => c > 0)).toBe(true);
  }
});

test('ringRadii returns one growing, capped radius per ring', () => {
  const radii = ringRadii(26);
  expect(radii.length).toBe(ringPlan(26).length);
  expect(radii[0]).toBe(21);
  for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeGreaterThan(radii[i - 1] - 0.001);
  expect(Math.max(...radii)).toBeLessThanOrEqual(40);
});

test('computeLayout puts the most-used skills on the innermost ring', () => {
  const skills = Array.from({ length: 26 }, (_, i) => ({
    id: `s${String(i).padStart(2, '0')}`, family: 'personal', usageCount: 26 - i,
  }));
  const nodes = computeLayout(skills);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  expect(byId.get('s00').ring).toBe(0);
  expect(byId.get('s25').ring).toBe(Math.max(...nodes.map((n) => n.ring)));
});

test('computeLayout keeps every node inside the 10..90 viewBox margin', () => {
  const skills = [
    { id: 'a', family: 'fam1', usageCount: 3 },
    { id: 'b', family: 'fam1', usageCount: 1 },
    { id: 'c', family: 'fam2', usageCount: 5 },
    { id: 'd', family: 'fam3', usageCount: 2 },
  ];
  for (const n of computeLayout(skills)) {
    expect(n.x).toBeGreaterThanOrEqual(10);
    expect(n.x).toBeLessThanOrEqual(90);
    expect(n.y).toBeGreaterThanOrEqual(10);
    expect(n.y).toBeLessThanOrEqual(90);
  }
});
