const os = require('os');
const path = require('path');

// Isolate state dir before requiring anything that reads secrets.
process.env.DASHBOARD_STATE_OVERRIDE = path.join(os.tmpdir(), `openai-usage-test-${process.pid}`);

const { fetchOpenAIUsage, startOfMonthUnix } = require('./openaiUsage');

const ENV_KEYS = ['OPENAI_ADMIN_KEY', 'OPENAI_API_KEY'];
function clearEnv() { ENV_KEYS.forEach((k) => delete process.env[k]); }
beforeEach(clearEnv);
afterAll(clearEnv);

// A fixed instant: 2026-07-20T12:00:00Z → month starts 2026-07-01T00:00Z.
const NOW = Date.UTC(2026, 6, 20, 12, 0, 0);
const JULY_START = Math.floor(Date.UTC(2026, 6, 1) / 1000);

function okResponse(json) {
  return { ok: true, status: 200, json: async () => json };
}

test('startOfMonthUnix returns first-of-month UTC midnight', () => {
  expect(startOfMonthUnix(NOW)).toBe(JULY_START);
});

test('returns no-key when no credential configured', async () => {
  const out = await fetchOpenAIUsage({ fetchImpl: () => { throw new Error('should not call'); }, nowMs: NOW });
  expect(out).toEqual({ connected: false, reason: 'no-key' });
});

test('sums cost buckets into month-to-date spend', async () => {
  process.env.OPENAI_ADMIN_KEY = 'sk-admin-test';
  let calledUrl = null;
  let calledAuth = null;
  const fetchImpl = async (url, opts) => {
    calledUrl = url;
    calledAuth = opts.headers.Authorization;
    return okResponse({
      data: [
        { results: [{ amount: { value: 1.25, currency: 'usd' } }] },
        { results: [{ amount: { value: 2.5, currency: 'usd' } }, { amount: { value: 0.25, currency: 'usd' } }] },
      ],
    });
  };
  const out = await fetchOpenAIUsage({ fetchImpl, nowMs: NOW });
  expect(out.connected).toBe(true);
  expect(out.spendUsd).toBe(4);
  expect(out.currency).toBe('usd');
  expect(out.periodStart).toBe(JULY_START);
  expect(out.label).toBe('July 2026 spend');
  expect(calledUrl).toContain(`start_time=${JULY_START}`);
  expect(calledAuth).toBe('Bearer sk-admin-test');
});

test('maps 401 to unauthorized (needs admin key)', async () => {
  process.env.OPENAI_API_KEY = 'sk-standard';
  const out = await fetchOpenAIUsage({ fetchImpl: async () => ({ ok: false, status: 401 }), nowMs: NOW });
  expect(out).toEqual({ connected: false, reason: 'unauthorized' });
});

test('maps other HTTP errors to http-<status>', async () => {
  process.env.OPENAI_API_KEY = 'sk-standard';
  const out = await fetchOpenAIUsage({ fetchImpl: async () => ({ ok: false, status: 500 }), nowMs: NOW });
  expect(out).toEqual({ connected: false, reason: 'http-500' });
});

test('maps thrown fetch to network-error', async () => {
  process.env.OPENAI_API_KEY = 'sk-standard';
  const out = await fetchOpenAIUsage({ fetchImpl: async () => { throw new Error('offline'); }, nowMs: NOW });
  expect(out).toEqual({ connected: false, reason: 'network-error' });
});

test('rounds spend to cents', async () => {
  process.env.OPENAI_ADMIN_KEY = 'sk-admin-test';
  const fetchImpl = async () => okResponse({ data: [{ results: [{ amount: { value: 1.239, currency: 'usd' } }] }] });
  const out = await fetchOpenAIUsage({ fetchImpl, nowMs: NOW });
  expect(out.spendUsd).toBe(1.24);
});
