// server/data/pricing.test.js
const { costForModels, PRICING } = require('./pricing');

test('costForModels prices input, output, cache write and cache read', () => {
  // 1M input @ $3 + 1M output @ $15 + 1M cacheCreation @ 3*1.25 + 1M cacheRead @ 3*0.1
  const cost = costForModels({
    'claude-sonnet-5': { input: 1e6, output: 1e6, cacheCreation: 1e6, cacheRead: 1e6 },
  });
  expect(cost).toBeCloseTo(3 + 15 + 3.75 + 0.3, 5);
});

test('costForModels sums across models and ignores unknown ids', () => {
  const cost = costForModels({
    'claude-opus-4-8': { input: 1e6, output: 0, cacheCreation: 0, cacheRead: 0 },
    'totally-made-up': { input: 1e9, output: 1e9, cacheCreation: 0, cacheRead: 0 },
  });
  expect(cost).toBeCloseTo(5, 5);
});

test('costForModels returns 0 for empty input', () => {
  expect(costForModels({})).toBe(0);
  expect(costForModels(undefined)).toBe(0);
});

test('PRICING carries the known model ids', () => {
  expect(PRICING['claude-sonnet-5']).toEqual({ input: 3, output: 15 });
  expect(PRICING['claude-opus-4-8']).toEqual({ input: 5, output: 25 });
  expect(PRICING['claude-haiku-4-5']).toEqual({ input: 1, output: 5 });
});
