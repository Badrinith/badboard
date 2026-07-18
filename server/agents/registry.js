const { loadConfig } = require('../state/config');

const claude = require('./claude');
const codex = require('./codex');
const gemini = require('./gemini');

const ADAPTERS = [claude, codex, gemini];

function getAdapter(id) {
  return ADAPTERS.find((a) => a.id === id) || claude;
}

function getActiveAdapter() {
  return getAdapter(loadConfig().agent || 'claude');
}

async function getActiveSessions() {
  return getActiveAdapter().parseSessions();
}

module.exports = { ADAPTERS, getAdapter, getActiveAdapter, getActiveSessions };
