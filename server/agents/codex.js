const fs = require('fs');
const path = require('path');
const os = require('os');

const CODEX_SESSIONS = path.join(os.homedir(), '.codex', 'sessions');

// Maps a rate-limit window length (minutes) to a short human label.
function windowLabel(minutes) {
  if (!minutes) return 'usage';
  if (minutes % 10080 === 0) return minutes === 10080 ? 'weekly' : `${minutes / 10080}w window`;
  if (minutes % 1440 === 0) return minutes === 1440 ? 'daily' : `${minutes / 1440}d window`;
  if (minutes % 60 === 0) return `${minutes / 60}h window`;
  return `${minutes}m window`;
}

// Pulls the OpenAI-reported usage out of a token_count event's rate_limits
// block. Prefers the primary window; falls back to secondary if only it exists.
function usageFromRateLimits(rateLimits) {
  if (!rateLimits) return null;
  const w = rateLimits.primary || rateLimits.secondary;
  if (!w || typeof w.used_percent !== 'number') return null;
  return {
    percent: Math.round(w.used_percent),
    windowMinutes: w.window_minutes ?? null,
    resetsAt: w.resets_at ?? null,
    label: windowLabel(w.window_minutes),
  };
}

function parseCodexSession(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
  let id = null;
  let startTime = null;
  let tokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
  let totalTokens = 0;
  let usage = null;

  for (const line of lines) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'session_meta') {
        id = event.payload.id;
        startTime = event.payload.timestamp;
      }
      if (event.type === 'event_msg' && event.payload?.type === 'token_count') {
        const info = event.payload.info;
        const u = info?.total_token_usage;
        if (u && typeof u.total_tokens === 'number') {
          // Codex's input_tokens is inclusive of cached tokens; split them so
          // the buckets mirror Claude's (input = fresh prompt tokens only).
          const cacheRead = u.cached_input_tokens || 0;
          tokens = {
            input: Math.max(0, (u.input_tokens || 0) - cacheRead),
            output: u.output_tokens || 0,
            cacheCreation: u.cache_write_input_tokens || 0,
            cacheRead,
          };
          totalTokens = u.total_tokens;
        }
        // rate_limits is the actual OpenAI usage window — keep the latest.
        const fresh = usageFromRateLimits(event.payload.rate_limits);
        if (fresh) usage = fresh;
      }
    } catch (_) { /* skip malformed lines */ }
  }

  if (!id) return null;

  return {
    id,
    startTime,
    durationMs: 0,
    tokens,
    models: totalTokens > 0 ? { codex: { ...tokens } } : {},
    filePaths: [],
    skills: {},
    usage,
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
  // Real OpenAI usage window, read from the most recent session file (filenames
  // are ISO-timestamped, so lexical sort = chronological). Returns null when no
  // session carries a rate_limits block yet.
  async getUsage() {
    const files = findSessionFiles(CODEX_SESSIONS).sort();
    for (let i = files.length - 1; i >= 0; i -= 1) {
      const session = parseCodexSession(files[i]);
      if (session && session.usage) return session.usage;
    }
    return null;
  },
  capabilities: { sessions: true, tokens: true, skills: false, projects: false },
};

module.exports = { ...codex, parseCodexSession };
