const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { loadClaudeJson } = require('../parsers/claudeJson');
const {
  computeSummary, computeStreak, xpFor, levelFor, xpForLevel, computeAchievements,
} = require('../aggregate');
const { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel } = require('../overview/aggregate');
const { countIdeas, countAutomations } = require('../overview/inventory');
const { costForModels } = require('../data/pricing');
const { isFeatureEnabled } = require('../state/config');
const { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH } = require('../lib/paths');

const router = express.Router();

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('insights')) return res.json({ enabled: false });

  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const skillUsage = claudeJson.skillUsage || {};
  const distinctSkillsUsed = Object.keys(skillUsage).length;

  const xp = xpFor(sessions, distinctSkillsUsed);
  const level = levelFor(xp);
  const models = mergeModels(sessions);
  const tools = mergeTools(sessions);
  const summary = computeSummary(sessions);

  res.json({
    enabled: true,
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
    ideas: countIdeas(CLAUDE_HOME),
    automations: countAutomations(CLAUDE_HOME),
    achievements: computeAchievements({
      sessions,
      distinctSkillsUsed,
      distinctProjects: new Set(sessions.map((s) => s.projectDir)).size,
    }),
  });
});

module.exports = router;
