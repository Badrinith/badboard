const express = require('express');
const { loadClaudeJson } = require('../parsers/claudeJson');
const {
  computeSummary, computeStreak, xpFor, levelFor, xpForLevel, computeAchievements,
} = require('../aggregate');
const { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel } = require('../overview/aggregate');
const { countIdeas, countAutomations } = require('../overview/inventory');
const { costForModels } = require('../data/pricing');
const { isFeatureEnabled } = require('../state/config');
const { getActiveAdapter } = require('../agents/registry');
const { CLAUDE_HOME, CLAUDE_JSON_PATH } = require('../lib/paths');

const router = express.Router();

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('insights')) return res.json({ enabled: false });

  // Reflect whichever agent is active, not just Claude. Session-derived stats
  // (tokens, models, streak, tools) come from the active adapter's sessions.
  const adapter = getActiveAdapter();
  const sessions = await adapter.parseSessions();
  const caps = adapter.capabilities || {};

  // Skill / project / inventory stats are Claude-specific; other adapters
  // report them as empty rather than borrowing Claude's numbers.
  const skillUsage = caps.skills ? (loadClaudeJson(CLAUDE_JSON_PATH).skillUsage || {}) : {};
  const distinctSkillsUsed = Object.keys(skillUsage).length;
  const distinctProjects = caps.projects
    ? new Set(sessions.map((s) => s.projectDir)).size
    : 0;

  const xp = xpFor(sessions, distinctSkillsUsed);
  const level = levelFor(xp);
  const models = mergeModels(sessions);
  const tools = mergeTools(sessions);
  const summary = computeSummary(sessions);

  res.json({
    enabled: true,
    agent: adapter.id,
    level,
    levelTitle: titleForLevel(level),
    xp,
    xpForNextLevel: xpForLevel(level + 1),
    sessions: summary.sessions,
    tokens: summary.tokens,
    activeDays: activeDays(sessions),
    streak: computeStreak(sessions),
    cost: isFeatureEnabled('cost') ? { usd: costForModels(models), estimate: true } : null,
    topModel: topModel(models),
    daily: dailyTokens(sessions, 14, Date.now()),
    tools,
    toolTotal: Object.values(tools).reduce((a, b) => a + b, 0),
    // Keep the object shape the frontend reads (.total/.plans/.specs, .hooks/.tasks)
    // so non-Claude agents show zeros, not NaN.
    ideas: caps.projects ? countIdeas(CLAUDE_HOME) : { plans: 0, specs: 0, total: 0 },
    automations: caps.projects ? countAutomations(CLAUDE_HOME) : { hooks: 0, tasks: 0, total: 0 },
    achievements: computeAchievements({
      sessions,
      distinctSkillsUsed,
      distinctProjects,
    }),
  });
});

module.exports = router;
