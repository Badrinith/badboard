const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadClaudeJson } = require('./claudeJson');
const { loadInstalledPlugins } = require('./installedPlugins');
const { rarityFor } = require('./rarity');
const { buildSkillCatalog } = require('./skillCatalog');
const { buildPluginCatalog } = require('./pluginCatalog');

test('loadClaudeJson falls back to empty object on missing file', () => {
  const data = loadClaudeJson('/nonexistent/path.json');
  expect(data).toEqual({});
});

test('rarityFor buckets usage counts', () => {
  expect(rarityFor(0)).toBe('uncaught');
  expect(rarityFor(1)).toBe('common');
  expect(rarityFor(5)).toBe('rare');
  expect(rarityFor(15)).toBe('epic');
  expect(rarityFor(50)).toBe('legendary');
});

test('buildSkillCatalog marks discovered-but-unused skills as uncaught', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'skills', 'my-skill'), { recursive: true });
  fs.writeFileSync(path.join(home, 'skills', 'my-skill', 'SKILL.md'), '# My Skill');

  const catalog = buildSkillCatalog(home, { plugins: {} }, { 'used-skill': { usageCount: 3, lastUsedAt: 1 } });
  const ids = catalog.map((c) => c.id).sort();
  expect(ids).toEqual(['my-skill', 'used-skill']);

  const mine = catalog.find((c) => c.id === 'my-skill');
  expect(mine.caught).toBe(false);
  expect(mine.rarity).toBe('uncaught');

  const used = catalog.find((c) => c.id === 'used-skill');
  expect(used.caught).toBe(true);
  expect(used.rarity).toBe('rare');
});

test('buildPluginCatalog cross-references pluginUsage by exact key', () => {
  const installed = { plugins: { 'foo@bar': [{ installPath: '/does/not/matter' }] } };
  const catalog = buildPluginCatalog({ 'foo@bar': { usageCount: 4, lastUsedAt: 1 } }, installed);
  expect(catalog).toEqual([
    { id: 'foo@bar', type: 'plugin', caught: true, usageCount: 4, lastUsedAt: 1, rarity: 'rare' },
  ]);
});
