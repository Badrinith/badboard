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

// Skill data (catalog, usage counts, co-occurrence links) is Claude-native: it
// lives in ~/.claude.json and ~/.claude/projects. Agents that don't record skill
// invocations (Codex, Gemini) would otherwise blank out the Skills screen — an
// empty constellation with no edges — so fall back to Claude's sessions for
// skill enrichment while the rest of the dashboard follows the active agent.
async function getSkillSessions() {
  const active = getActiveAdapter();
  if (active.capabilities && active.capabilities.skills) return active.parseSessions();
  return claude.parseSessions();
}

module.exports = { ADAPTERS, getAdapter, getActiveAdapter, getActiveSessions, getSkillSessions };
