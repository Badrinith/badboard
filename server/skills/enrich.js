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
  const pairs = (n) => (n * (n - 1)) / 2;
  let candidates = 0;
  let kept = 0;
  for (const s of sessions) {
    const all = Object.keys(s.skills || {});
    const ids = all
      .filter((id) => !keepIds || keepIds.has(id))
      .sort();
    candidates += pairs(all.length);
    kept += pairs(ids.length);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}\t${ids[j]}`;
        weights.set(key, (weights.get(key) || 0) + 1);
      }
    }
  }
  // A near-total wipeout almost always means the catalog and the sessions
  // disagree about skill id namespacing, not that the skills really are
  // unrelated — surface it instead of silently returning an empty constellation.
  if (keepIds && candidates > 0 && kept < candidates * 0.1) {
    console.warn(`buildSkillLinks: keepIds filter dropped ${candidates - kept}/${candidates} candidates — check skill id namespacing`);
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
