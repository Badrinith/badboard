const os = require('os');
const fs = require('fs');
const path = require('path');

// Isolate the state dir so the real ~/.claude-dashboard is never touched.
const TMP = path.join(os.tmpdir(), `secrets-test-${process.pid}`);
process.env.DASHBOARD_STATE_OVERRIDE = TMP;

const { getOpenAIKey, hasOpenAIKey } = require('./secrets');

const ENV_KEYS = ['OPENAI_ADMIN_KEY', 'OPENAI_API_KEY'];
function clearEnv() { ENV_KEYS.forEach((k) => delete process.env[k]); }

beforeEach(() => {
  clearEnv();
  fs.rmSync(TMP, { recursive: true, force: true });
});
afterAll(() => {
  clearEnv();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('returns null when no key configured', () => {
  expect(getOpenAIKey()).toBeNull();
  expect(hasOpenAIKey()).toBe(false);
});

test('reads admin key from env with source=env', () => {
  process.env.OPENAI_ADMIN_KEY = 'sk-admin-abc';
  expect(getOpenAIKey()).toEqual({ key: 'sk-admin-abc', source: 'env' });
  expect(hasOpenAIKey()).toBe(true);
});

test('admin key takes precedence over standard key', () => {
  process.env.OPENAI_ADMIN_KEY = 'sk-admin-abc';
  process.env.OPENAI_API_KEY = 'sk-standard';
  expect(getOpenAIKey().key).toBe('sk-admin-abc');
});

test('falls back to standard env key', () => {
  process.env.OPENAI_API_KEY = 'sk-standard';
  expect(getOpenAIKey()).toEqual({ key: 'sk-standard', source: 'env' });
});

test('reads key from secrets.json when env absent', () => {
  fs.mkdirSync(TMP, { recursive: true });
  fs.writeFileSync(path.join(TMP, 'secrets.json'), JSON.stringify({ openaiApiKey: 'sk-from-file' }));
  expect(getOpenAIKey()).toEqual({ key: 'sk-from-file', source: 'file' });
});

test('env overrides secrets.json', () => {
  fs.mkdirSync(TMP, { recursive: true });
  fs.writeFileSync(path.join(TMP, 'secrets.json'), JSON.stringify({ openaiApiKey: 'sk-from-file' }));
  process.env.OPENAI_API_KEY = 'sk-from-env';
  expect(getOpenAIKey().key).toBe('sk-from-env');
});

test('ignores blank/whitespace keys', () => {
  process.env.OPENAI_API_KEY = '   ';
  expect(getOpenAIKey()).toBeNull();
});
