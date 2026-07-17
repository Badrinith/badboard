const { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel } = require('./aggregate');

function s(over) {
  return { endTime: null, models: {}, tools: {}, tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 }, ...over };
}

test('mergeModels and mergeTools sum across sessions', () => {
  const sessions = [
    s({ models: { a: { input: 1, output: 2, cacheCreation: 0, cacheRead: 0 } }, tools: { Bash: 2 } }),
    s({ models: { a: { input: 3, output: 4, cacheCreation: 1, cacheRead: 5 } }, tools: { Bash: 1, Read: 4 } }),
  ];
  expect(mergeModels(sessions)).toEqual({ a: { input: 4, output: 6, cacheCreation: 1, cacheRead: 5 } });
  expect(mergeTools(sessions)).toEqual({ Bash: 3, Read: 4 });
});

test('topModel returns the biggest by total tokens with its share', () => {
  const models = {
    big: { input: 70, output: 0, cacheCreation: 0, cacheRead: 0 },
    small: { input: 30, output: 0, cacheCreation: 0, cacheRead: 0 },
  };
  expect(topModel(models)).toEqual({ id: 'big', share: 0.7 });
  expect(topModel({})).toBeNull();
});

test('dailyTokens zero-fills and buckets by end date, oldest first', () => {
  const now = new Date('2026-07-03T12:00:00Z').getTime();
  const sessions = [
    s({ endTime: '2026-07-03T09:00:00.000Z', tokens: { input: 5, output: 5, cacheCreation: 0, cacheRead: 0 } }),
    s({ endTime: '2026-07-01T09:00:00.000Z', tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  expect(dailyTokens(sessions, 3, now)).toEqual([
    { date: '2026-07-01', tokens: 2 },
    { date: '2026-07-02', tokens: 0 },
    { date: '2026-07-03', tokens: 10 },
  ]);
});

test('activeDays counts distinct days', () => {
  const sessions = [
    s({ endTime: '2026-07-01T09:00:00.000Z' }),
    s({ endTime: '2026-07-01T20:00:00.000Z' }),
    s({ endTime: '2026-07-02T09:00:00.000Z' }),
    s({ endTime: null }),
  ];
  expect(activeDays(sessions)).toBe(2);
});

test('titleForLevel buckets levels', () => {
  expect(titleForLevel(1)).toBe('Apprentice');
  expect(titleForLevel(10)).toBe('Builder');
  expect(titleForLevel(24)).toBe('Architect');
  expect(titleForLevel(25)).toBe('Luminary');
});
