const { getOpenAIKey } = require('../lib/secrets');

const COSTS_URL = 'https://api.openai.com/v1/organization/costs';

// Unix seconds for 00:00 UTC on the first of the month containing `nowMs`.
function startOfMonthUnix(nowMs) {
  const d = new Date(nowMs);
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
}

function monthLabel(nowMs) {
  return new Date(nowMs).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Fetches this-month spend from OpenAI's org Costs API and normalizes it.
// Never throws for the caller's benefit — every failure path returns a
// { connected: false, reason } object so routes/UI can degrade gracefully.
// `fetchImpl` and `nowMs` are injectable for deterministic tests.
async function fetchOpenAIUsage({ fetchImpl = globalThis.fetch, nowMs = Date.now() } = {}) {
  const cred = getOpenAIKey();
  if (!cred) return { connected: false, reason: 'no-key' };
  if (typeof fetchImpl !== 'function') return { connected: false, reason: 'no-fetch' };

  const startTime = startOfMonthUnix(nowMs);
  const url = `${COSTS_URL}?start_time=${startTime}&limit=180`;

  let res;
  try {
    res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${cred.key}`, 'Content-Type': 'application/json' },
    });
  } catch (_) {
    return { connected: false, reason: 'network-error' };
  }

  if (res.status === 401 || res.status === 403) {
    // Standard keys can't read org costs — the user needs an Admin key.
    return { connected: false, reason: 'unauthorized' };
  }
  if (!res.ok) return { connected: false, reason: `http-${res.status}` };

  let body;
  try {
    body = await res.json();
  } catch (_) {
    return { connected: false, reason: 'bad-json' };
  }

  // Sum every bucket's cost results into a single month-to-date figure.
  let spendUsd = 0;
  let currency = 'usd';
  for (const bucket of body.data || []) {
    for (const result of bucket.results || []) {
      const amount = result.amount || {};
      if (typeof amount.value === 'number') spendUsd += amount.value;
      if (amount.currency) currency = amount.currency;
    }
  }

  return {
    connected: true,
    source: 'openai-costs-api',
    spendUsd: Math.round(spendUsd * 100) / 100,
    currency,
    periodStart: startTime,
    label: `${monthLabel(nowMs)} spend`,
    keySource: cred.source,
  };
}

module.exports = { fetchOpenAIUsage, startOfMonthUnix };
