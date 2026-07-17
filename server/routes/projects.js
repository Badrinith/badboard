const os = require('os');
const path = require('path');
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { discoverProjects, rootFor, isExcluded, clearRootCache } = require('../projects/discover');
const { detectStack, previewKind } = require('../projects/stack');
const { costForModels } = require('../data/pricing');
const { readState, writeState } = require('../state/store');
const { isFeatureEnabled } = require('../state/config');
const { CLAUDE_PROJECTS } = require('../lib/paths');

const router = express.Router();
const STATUSES = ['shipped', 'prep', 'building', 'reference'];

function emptyPayload() {
  return { enabled: false, projects: [] };
}

function autoStatus(lastActiveAt, now) {
  if (!lastActiveAt) return 'reference';
  const days = (now - new Date(lastActiveAt).getTime()) / 86400000;
  if (days <= 7) return 'building';
  if (days <= 30) return 'prep';
  return 'reference';
}

function mergeModels(target, models) {
  for (const [id, t] of Object.entries(models || {})) {
    const m = target[id] || (target[id] = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });
    m.input += t.input || 0;
    m.output += t.output || 0;
    m.cacheCreation += t.cacheCreation || 0;
    m.cacheRead += t.cacheRead || 0;
  }
}

async function build() {
  const home = os.homedir();
  // Clear the directory memo once per request. The memo's value is WITHIN a
  // single build (~1000 touched paths collapse to a handful of roots), so
  // clearing per request keeps the speed-up while preventing a stale answer
  // for a repo that was `git init`'d after the server started.
  clearRootCache();
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const discovered = discoverProjects(sessions, home);
  const overrides = readState('project-status.json', {});
  const now = Date.now();
  const costEnabled = isFeatureEnabled('cost');

  const projects = discovered.map(({ root, edits }) => {
    // roll up only the sessions that touched this root
    let sessionCount = 0;
    let tokens = 0;
    let lastActiveAt = null;
    const models = {};

    for (const s of sessions) {
      const touched = (s.filePaths || []).some((p) => !isExcluded(p) && rootFor(p, home) === root);
      if (!touched) continue;
      sessionCount += 1;
      const t = s.tokens || {};
      tokens += (t.input || 0) + (t.output || 0) + (t.cacheCreation || 0) + (t.cacheRead || 0);
      mergeModels(models, s.models);
      if (s.endTime && (!lastActiveAt || s.endTime > lastActiveAt)) lastActiveAt = s.endTime;
    }

    const stack = detectStack(root);
    const override = overrides[root];
    return {
      id: root,
      name: path.basename(root),
      root,
      edits,
      stack,
      preview: previewKind(stack),
      sessions: sessionCount,
      tokens,
      cost: costEnabled ? costForModels(models) : null,
      lastActiveAt,
      status: override || autoStatus(lastActiveAt, now),
      statusSource: override ? 'manual' : 'auto',
    };
  });

  return { enabled: true, projects };
}

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('projects')) return res.json(emptyPayload());
  res.json(await build());
});

router.post('/override', async (req, res) => {
  if (!isFeatureEnabled('projects')) return res.json(emptyPayload());
  const { id, status } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'unknown status' });

  const overrides = readState('project-status.json', {});
  overrides[id] = status;
  writeState('project-status.json', overrides);
  res.json(await build());
});

module.exports = router;
