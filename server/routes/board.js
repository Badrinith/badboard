const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { assembleBoard } = require('../board/assemble');
const { readState, writeState } = require('../state/store');
const { loadConfig, isFeatureEnabled } = require('../state/config');
const { CLAUDE_HOME, CLAUDE_PROJECTS } = require('../lib/paths');

const router = express.Router();

function disabledBoard() {
  return { enabled: false, columns: { backlog: [], next: [], inprogress: [], done: [] }, counts: { backlog: 0, next: 0, inprogress: 0, done: 0 } };
}

async function buildBoard() {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const overrides = readState('board.json', { columns: {}, dismissed: [] });
  const cfg = loadConfig();
  const board = assembleBoard({
    claudeHome: CLAUDE_HOME,
    sessions,
    overrides,
    now: Date.now(),
    scanOptOut: cfg.scanOptOut,
  });
  return { enabled: true, columns: board.columns, counts: board.counts };
}

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('board')) {
    return res.json(disabledBoard());
  }
  res.json(await buildBoard());
});

router.post('/override', async (req, res) => {
  if (!isFeatureEnabled('board')) {
    return res.json(disabledBoard());
  }
  const { id, column, dismissed } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  const state = readState('board.json', { columns: {}, dismissed: [] });
  state.columns = state.columns || {};
  state.dismissed = state.dismissed || [];
  if (dismissed) {
    if (!state.dismissed.includes(id)) state.dismissed.push(id);
  } else if (column) {
    state.columns[id] = column;
  }
  writeState('board.json', state);
  res.json(await buildBoard());
});

module.exports = router;
