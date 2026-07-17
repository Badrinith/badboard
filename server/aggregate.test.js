const {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
} = require('./aggregate');

function session(overrides) {
  return {
    sessionId: 's', projectDir: '/proj', filePath: 'x', messageCount: 1,
    startTime: null, endTime: null, durationMs: 0,
    tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 },
    ...overrides,
  };
}

test('computeSummary sums sessions and total tokens', () => {
  const sessions = [
    session({ tokens: { input: 10, output: 10, cacheCreation: 0, cacheRead: 0 } }),
    session({ tokens: { input: 5, output: 5, cacheCreation: 5, cacheRead: 5 } }),
  ];
  expect(computeSummary(sessions)).toEqual({ sessions: 2, tokens: 40 });
});

test('xpFor and levelFor produce increasing thresholds', () => {
  expect(xpForLevel(1)).toBe(0);
  expect(xpForLevel(2)).toBe(100);
  expect(levelFor(0)).toBe(1);
  expect(levelFor(150)).toBe(2);
  expect(xpFor([session({}), session({})], 3)).toBe(2 * 10 + 3 * 50);
});

test('xpFor scores tokens per million so real histories stay on a legible curve', () => {
  const heavy = session({ tokens: { input: 2000000000, output: 0, cacheCreation: 0, cacheRead: 0 } });
  // 2B tokens -> 2000 XP (not 2,000,000). 1 session * 10 + 0 skills + 2000.
  expect(xpFor([heavy], 0)).toBe(10 + 2000);
  expect(levelFor(xpFor([heavy], 0))).toBeLessThan(20);
});

test('computeProjects groups by projectDir and derives status', () => {
  const recent = new Date().toISOString();
  const sessions = [
    session({ projectDir: '/a', endTime: recent, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
    session({ projectDir: '/a', endTime: recent, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  const projects = computeProjects(sessions);
  expect(projects).toHaveLength(1);
  expect(projects[0]).toMatchObject({ projectDir: '/a', sessionCount: 2, tokens: 4, status: 'active' });
});

test('computeAchievements unlocks based on thresholds', () => {
  const nightSession = session({ startTime: new Date(2026, 0, 1, 3, 0, 0).toISOString() });
  const longSession = session({ durationMs: 5 * 60 * 60 * 1000 });
  const result = computeAchievements({
    sessions: [nightSession, longSession],
    distinctSkillsUsed: 12,
    distinctProjects: 4,
  });
  const byId = Object.fromEntries(result.map((a) => [a.id, a.unlocked]));
  expect(byId).toEqual({
    skill_collector: true,
    night_owl: true,
    polyglot: true,
    marathoner: true,
  });
});

test('computeWrapped picks top skill, longest session, busiest day', () => {
  const sessions = [
    session({ projectDir: '/a', endTime: '2026-07-01T10:00:00.000Z', durationMs: 1000, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
    session({ projectDir: '/a', endTime: '2026-07-01T12:00:00.000Z', durationMs: 5000, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  const skillUsage = { 'skill-a': { usageCount: 9 }, 'skill-b': { usageCount: 2 } };
  const wrapped = computeWrapped(sessions, skillUsage);
  expect(wrapped.totalSessions).toBe(2);
  expect(wrapped.topSkill).toEqual({ name: 'skill-a', count: 9 });
  expect(wrapped.longestSession.durationMs).toBe(5000);
  expect(wrapped.busiestDay).toEqual({ date: '2026-07-01', count: 2 });
});
