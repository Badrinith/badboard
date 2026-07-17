const os = require('os');
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { loadClaudeJson } = require('../parsers/claudeJson');
const { loadInstalledPlugins } = require('../parsers/installedPlugins');
const { buildSkillCatalog } = require('../parsers/skillCatalog');
const { buildPluginCatalog } = require('../parsers/pluginCatalog');
const { buildSkillLinks, attachEnrichment } = require('../skills/enrich');
const { clearRootCache } = require('../projects/discover');
const { isFeatureEnabled } = require('../state/config');
const {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
} = require('../aggregate');
const { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH, INSTALLED_PLUGINS_PATH } = require('../lib/paths');

const router = express.Router();

function filterByRange(sessions, range) {
  if (range !== 'month') return sessions;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  return sessions.filter((s) => s.startTime && s.startTime >= monthStart);
}

router.get('/summary', async (req, res) => {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const skillUsage = claudeJson.skillUsage || {};
  const distinctSkillsUsed = Object.keys(skillUsage).length;
  const xp = xpFor(sessions, distinctSkillsUsed);
  const level = levelFor(xp);

  res.json({
    ...computeSummary(sessions),
    mascotState: mascotState(sessions),
    streak: computeStreak(sessions),
    level,
    xp,
    xpForNextLevel: xpForLevel(level + 1),
    distinctSkillsUsed,
    todayStats: computeSummary(filterSince(sessions, 1)),
    weekStats: computeSummary(filterSince(sessions, 7)),
  });
});

router.get('/skills', async (req, res) => {
  if (!isFeatureEnabled('skills')) return res.json({ enabled: false, skills: [], plugins: [], links: [] });

  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const installedPlugins = loadInstalledPlugins(INSTALLED_PLUGINS_PATH);
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  clearRootCache();
  const catalog = buildSkillCatalog(CLAUDE_HOME, installedPlugins, claudeJson.skillUsage || {});

  res.json({
    enabled: true,
    skills: attachEnrichment(catalog, sessions, os.homedir()),
    plugins: buildPluginCatalog(claudeJson.pluginUsage || {}, installedPlugins),
    links: buildSkillLinks(sessions),
  });
});

router.get('/timeline', async (req, res) => {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const range = req.query.range === 'month' ? 'month' : 'all';
  const filtered = filterByRange(sessions, range);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const distinctSkillsUsed = Object.keys(claudeJson.skillUsage || {}).length;
  const distinctProjects = new Set(filtered.map((s) => s.projectDir)).size;

  res.json({
    wrapped: computeWrapped(filtered, claudeJson.skillUsage || {}),
    achievements: computeAchievements({ sessions: filtered, distinctSkillsUsed, distinctProjects }),
  });
});

module.exports = router;
