function tokenTotal(session) {
  const t = session.tokens;
  return t.input + t.output + t.cacheCreation + t.cacheRead;
}

function computeSummary(sessions) {
  return sessions.reduce(
    (acc, s) => ({ sessions: acc.sessions + 1, tokens: acc.tokens + tokenTotal(s) }),
    { sessions: 0, tokens: 0 }
  );
}

function filterSince(sessions, days) {
  const cutoff = Date.now() - days * 86400000;
  return sessions.filter((s) => s.endTime && new Date(s.endTime).getTime() >= cutoff);
}

function computeStreak(sessions) {
  const activeDays = new Set(sessions.filter((s) => s.endTime).map((s) => s.endTime.slice(0, 10)));
  let streak = 0;
  const cursor = new Date();
  if (!activeDays.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function mascotState(sessions) {
  const lastActive = sessions.reduce((max, s) => (s.endTime && s.endTime > max ? s.endTime : max), '');
  if (!lastActive) return 'dormant';
  const daysSince = (Date.now() - new Date(lastActive).getTime()) / 86400000;
  if (daysSince <= 1) return 'energized';
  if (daysSince <= 3) return 'content';
  if (daysSince <= 7) return 'sleepy';
  return 'dormant';
}

// Tokens are scored per MILLION, not per thousand. Cache-read tokens dominate
// real usage (billions), so tokens/1000 produced levels in the hundreds and put
// every real user past the top title band instantly, making levels meaningless.
// Per-million keeps the curve legible across a real history.
const TOKENS_PER_XP = 1e6;

function xpFor(sessions, distinctSkillsUsed) {
  const totalTokens = sessions.reduce((sum, s) => sum + tokenTotal(s), 0);
  return sessions.length * 10 + distinctSkillsUsed * 50 + Math.floor(totalTokens / TOKENS_PER_XP);
}

function xpForLevel(level) {
  return (level - 1) * (level - 1) * 100;
}

function levelFor(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  return level;
}

function computeProjects(sessions) {
  const byProject = new Map();
  for (const s of sessions) {
    if (!byProject.has(s.projectDir)) {
      byProject.set(s.projectDir, { projectDir: s.projectDir, sessionCount: 0, tokens: 0, lastActiveAt: null });
    }
    const p = byProject.get(s.projectDir);
    p.sessionCount += 1;
    p.tokens += tokenTotal(s);
    if (s.endTime && (!p.lastActiveAt || s.endTime > p.lastActiveAt)) p.lastActiveAt = s.endTime;
  }

  const now = Date.now();
  return Array.from(byProject.values())
    .map((p) => {
      const daysSince = p.lastActiveAt ? (now - new Date(p.lastActiveAt).getTime()) / 86400000 : Infinity;
      const status = daysSince <= 7 ? 'active' : daysSince <= 30 ? 'dormant' : 'archived';
      return { ...p, status };
    })
    .sort((a, b) => b.sessionCount - a.sessionCount);
}

function computeAchievements({ sessions, distinctSkillsUsed, distinctProjects }) {
  const hasNightOwlSession = sessions.some((s) => s.startTime && new Date(s.startTime).getHours() < 5);
  const hasMarathon = sessions.some((s) => s.durationMs >= 4 * 60 * 60 * 1000);

  return [
    { id: 'skill_collector', name: 'Skill Collector', description: 'Used 10+ distinct skills', unlocked: distinctSkillsUsed >= 10 },
    { id: 'night_owl', name: 'Night Owl', description: 'Started a session before 5am', unlocked: hasNightOwlSession },
    { id: 'polyglot', name: 'Polyglot', description: 'Active in 3+ project directories', unlocked: distinctProjects >= 3 },
    { id: 'marathoner', name: 'Marathoner', description: 'A single session over 4 hours', unlocked: hasMarathon },
  ];
}

function computeWrapped(sessions, skillUsage) {
  const totalTokens = sessions.reduce((sum, s) => sum + tokenTotal(s), 0);
  const topSkillEntry = Object.entries(skillUsage).sort((a, b) => b[1].usageCount - a[1].usageCount)[0];
  const topProject = computeProjects(sessions)[0] || null;
  const longestSession = sessions.reduce((max, s) => (s.durationMs > (max ? max.durationMs : -1) ? s : max), null);

  const byDay = new Map();
  for (const s of sessions) {
    if (!s.endTime) continue;
    const day = s.endTime.slice(0, 10);
    byDay.set(day, (byDay.get(day) || 0) + 1);
  }
  let busiestDay = null;
  for (const [date, count] of byDay.entries()) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
  }

  return {
    totalSessions: sessions.length,
    totalTokens,
    topSkill: topSkillEntry ? { name: topSkillEntry[0], count: topSkillEntry[1].usageCount } : null,
    topProject,
    longestSession,
    busiestDay,
  };
}

module.exports = {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
};
