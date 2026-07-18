const fs = require('fs');
const path = require('path');
const os = require('os');

const CODEX_SESSIONS = path.join(os.homedir(), '.codex', 'sessions');

function parseCodexSession(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
  let id = null;
  let startTime = null;
  let totalTokens = 0;

  for (const line of lines) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'session_meta') {
        id = event.payload.id;
        startTime = event.payload.timestamp;
      }
      if (event.type === 'event_msg' && event.payload?.type === 'token_count') {
        const t = event.payload.info?.total_token_usage?.total_tokens;
        if (typeof t === 'number') totalTokens = t;
      }
    } catch (_) { /* skip malformed lines */ }
  }

  if (!id) return null;

  return {
    id,
    startTime,
    durationMs: 0,
    tokens: { input: 0, output: totalTokens, cacheCreation: 0, cacheRead: 0 },
    models: totalTokens > 0
      ? { codex: { input: 0, output: totalTokens, cacheCreation: 0, cacheRead: 0 } }
      : {},
    filePaths: [],
    skills: {},
  };
}

function findSessionFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  try {
    for (const year of fs.readdirSync(dir)) {
      const yearDir = path.join(dir, year);
      if (!fs.statSync(yearDir).isDirectory()) continue;
      for (const month of fs.readdirSync(yearDir)) {
        const monthDir = path.join(yearDir, month);
        if (!fs.statSync(monthDir).isDirectory()) continue;
        for (const day of fs.readdirSync(monthDir)) {
          const dayDir = path.join(monthDir, day);
          if (!fs.statSync(dayDir).isDirectory()) continue;
          for (const file of fs.readdirSync(dayDir)) {
            if (file.endsWith('.jsonl')) results.push(path.join(dayDir, file));
          }
        }
      }
    }
  } catch (_) { /* return whatever we found */ }
  return results;
}

const codex = {
  id: 'codex',
  label: 'Codex',
  tint: '#5EE6A8',
  detect() {
    if (!fs.existsSync(CODEX_SESSIONS)) return false;
    return findSessionFiles(CODEX_SESSIONS).length > 0;
  },
  async parseSessions() {
    return findSessionFiles(CODEX_SESSIONS).map(parseCodexSession).filter(Boolean);
  },
  capabilities: { sessions: true, tokens: true, skills: false, projects: false },
};

module.exports = { ...codex, parseCodexSession };
