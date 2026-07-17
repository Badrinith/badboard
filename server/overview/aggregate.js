const EMPTY = () => ({ input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });

function tokenTotal(t) {
  return (t.input || 0) + (t.output || 0) + (t.cacheCreation || 0) + (t.cacheRead || 0);
}

function mergeModels(sessions) {
  const out = {};
  for (const s of sessions) {
    for (const [id, t] of Object.entries(s.models || {})) {
      const m = out[id] || (out[id] = EMPTY());
      m.input += t.input || 0;
      m.output += t.output || 0;
      m.cacheCreation += t.cacheCreation || 0;
      m.cacheRead += t.cacheRead || 0;
    }
  }
  return out;
}

function mergeTools(sessions) {
  const out = {};
  for (const s of sessions) {
    for (const [name, n] of Object.entries(s.tools || {})) {
      out[name] = (out[name] || 0) + n;
    }
  }
  return out;
}

function topModel(models) {
  const entries = Object.entries(models || {});
  if (!entries.length) return null;
  const totals = entries.map(([id, t]) => [id, tokenTotal(t)]);
  const all = totals.reduce((sum, [, n]) => sum + n, 0);
  const best = totals.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { id: best[0], share: all ? best[1] / all : 0 };
}

function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function dailyTokens(sessions, days, now) {
  const buckets = new Map();
  for (let i = days - 1; i >= 0; i--) {
    buckets.set(dayKey(now - i * 86400000), 0);
  }
  for (const s of sessions) {
    if (!s.endTime) continue;
    const key = s.endTime.slice(0, 10);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + tokenTotal(s.tokens || {}));
  }
  return Array.from(buckets.entries()).map(([date, tokens]) => ({ date, tokens }));
}

function activeDays(sessions) {
  const set = new Set();
  for (const s of sessions) if (s.endTime) set.add(s.endTime.slice(0, 10));
  return set.size;
}

function titleForLevel(level) {
  if (level < 5) return 'Apprentice';
  if (level < 15) return 'Builder';
  if (level < 25) return 'Architect';
  return 'Luminary';
}

module.exports = { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel, tokenTotal };
