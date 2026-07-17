import { test, expect } from 'vitest';
import { colorForFamily, radiusFor, computeLayout, shortName } from './layout';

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

test('radiusFor grows with usage but stays clamped between 3 and 9', () => {
  expect(radiusFor(0)).toBeCloseTo(3);
  expect(radiusFor(1)).toBeCloseTo(4.3);
  expect(radiusFor(100)).toBe(9);
});

test('radiusFor clamps negative usage to minimum radius of 3', () => {
  expect(radiusFor(-10)).toBe(3);
  expect(radiusFor(-100)).toBe(3);
});

test('computeLayout places a single skill at the map center', () => {
  const nodes = computeLayout([{ id: 'solo', family: 'personal', usageCount: 2 }]);
  expect(nodes).toEqual([
    { id: 'solo', family: 'personal', x: 50, y: 50, r: radiusFor(2), color: colorForFamily('personal', ['personal']) },
  ]);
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
