const { readState, writeState } = require('./store');

const DEFAULT_CONFIG = {
  features: {
    board: true,
    insights: true,
    projects: true,
    skills: true,
    context: true,
    automations: true,
    cost: true,
    fiveHourWindow: true,
    vectorMap: true,
  },
  motion: 'full', // 'full' | 'reduced' | 'off'
  // theme is NOT the source of truth — the frontend keeps theme in
  // localStorage (useTheme) to avoid two authorities; this key is unused.
  theme: 'dark',
  accent: '#F5B33F',
  tokenTarget: 20000000,
  agent: 'claude',
  scanOptOut: [],
};

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (DANGEROUS_KEYS.has(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function loadConfig() {
  return deepMerge(DEFAULT_CONFIG, readState('config.json', {}));
}

function saveConfig(patch) {
  const merged = deepMerge(loadConfig(), patch);
  writeState('config.json', merged);
  return merged;
}

function isFeatureEnabled(key) {
  return loadConfig().features[key] !== false;
}

module.exports = { DEFAULT_CONFIG, loadConfig, saveConfig, isFeatureEnabled, deepMerge };
