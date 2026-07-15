const fs = require('fs');
const path = require('path');
const { rarityFor } = require('./rarity');

function listSkillDirs(skillsRoot) {
  if (!fs.existsSync(skillsRoot)) return [];
  return fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .filter((e) => fs.existsSync(path.join(skillsRoot, e.name, 'SKILL.md')))
    .map((e) => e.name);
}

function discoverSkillIds(claudeHome, installedPlugins) {
  const ids = new Set();
  for (const name of listSkillDirs(path.join(claudeHome, 'skills'))) {
    ids.add(name);
  }
  for (const [pluginKey, entries] of Object.entries(installedPlugins.plugins || {})) {
    const shortName = pluginKey.split('@')[0];
    for (const entry of entries) {
      if (!entry.installPath) continue;
      for (const name of listSkillDirs(path.join(entry.installPath, 'skills'))) {
        ids.add(`${shortName}:${name}`);
      }
    }
  }
  return ids;
}

function buildSkillCatalog(claudeHome, installedPlugins, skillUsage) {
  const discovered = discoverSkillIds(claudeHome, installedPlugins);
  const allIds = new Set([...Object.keys(skillUsage), ...discovered]);

  return Array.from(allIds)
    .map((id) => {
      const usage = skillUsage[id];
      const usageCount = usage ? usage.usageCount : 0;
      return {
        id,
        type: 'skill',
        caught: !!usage,
        usageCount,
        lastUsedAt: usage ? usage.lastUsedAt : null,
        rarity: rarityFor(usageCount),
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount);
}

module.exports = { buildSkillCatalog, discoverSkillIds, listSkillDirs };
