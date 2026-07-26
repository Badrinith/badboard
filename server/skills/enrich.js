const path = require('path');
const { discoverProjects, rootFor, isExcluded } = require('../projects/discover');
const { familyFor } = require('./family');

// Co-occurrence edges: two skills invoked in the same session are related, and
// the weight is how many sessions they shared. `keepIds`, when given, drops
// edges touching a skill the map won't draw, so the maxEdges budget is spent on
// edges that actually render.
function buildSkillLinks(sessions, options = 40) {
  const { maxEdges = 40, keepIds = null } = typeof options === 'number' ? { maxEdges: options } : options;
  const weights = new Map();
  for (const s of sessions) {
    const ids = Object.keys(s.skills || {})
      .filter((id) => !keepIds || keepIds.has(id))
      .sort();
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}\t${ids[j]}`;
        weights.set(key, (weights.get(key) || 0) + 1);
      }
    }
  }
  return Array.from(weights.entries())
    .map(([key, weight]) => {
      const [source, target] = key.split('\t');
      return { source, target, weight };
    })
    .sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source) || a.target.localeCompare(b.target))
    .slice(0, maxEdges);
}

function attachEnrichment(catalog, sessions, homeDir) {
  const discovered = new Set(discoverProjects(sessions, homeDir).map((p) => p.root));
  const usedIn = new Map();

  for (const s of sessions) {
    const skillIds = Object.keys(s.skills || {});
    if (!skillIds.length) continue;

    const roots = new Set();
    for (const p of s.filePaths || []) {
      if (isExcluded(p)) continue;
      const root = rootFor(p, homeDir);
      if (root && discovered.has(root)) roots.add(root);
    }
    if (!roots.size) continue;

    for (const id of skillIds) {
      if (!usedIn.has(id)) usedIn.set(id, new Set());
      for (const root of roots) usedIn.get(id).add(root);
    }
  }

  return catalog.map((entry) => ({
    ...entry,
    family: familyFor(entry.id),
    usedIn: [...new Set(Array.from(usedIn.get(entry.id) || []).map((root) => path.basename(root)))].sort(),
  }));
}

module.exports = { buildSkillLinks, attachEnrichment };
