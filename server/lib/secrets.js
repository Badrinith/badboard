const { readState } = require('../state/store');

// Resolves the OpenAI key WITHOUT ever logging or returning it in bulk.
// Precedence: an org Admin key (needed for the org usage/costs endpoints),
// then a standard key, from the environment first, then a gitignored local
// secrets file at ~/.claude-dashboard/secrets.json:
//   { "openaiAdminKey": "sk-admin-...", "openaiApiKey": "sk-..." }
// Env always wins so CI / shells can override the file.
function getOpenAIKey() {
  const envKey = process.env.OPENAI_ADMIN_KEY || process.env.OPENAI_API_KEY;
  if (envKey && envKey.trim()) return { key: envKey.trim(), source: 'env' };

  const secrets = readState('secrets.json', {});
  const fileKey = secrets.openaiAdminKey || secrets.openaiApiKey;
  if (fileKey && String(fileKey).trim()) return { key: String(fileKey).trim(), source: 'file' };

  return null;
}

// Safe boolean for surfacing "is a key configured?" without exposing it.
function hasOpenAIKey() {
  return getOpenAIKey() !== null;
}

module.exports = { getOpenAIKey, hasOpenAIKey };
