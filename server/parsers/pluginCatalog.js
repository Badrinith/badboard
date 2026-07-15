const { rarityFor } = require('./rarity');

function buildPluginCatalog(pluginUsage, installedPlugins) {
  const ids = Object.keys(installedPlugins.plugins || {});

  return ids
    .map((id) => {
      const usage = pluginUsage[id];
      const usageCount = usage ? usage.usageCount : 0;
      return {
        id,
        type: 'plugin',
        caught: usageCount > 0,
        usageCount,
        lastUsedAt: usage ? usage.lastUsedAt : null,
        rarity: rarityFor(usageCount),
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount);
}

module.exports = { buildPluginCatalog };
