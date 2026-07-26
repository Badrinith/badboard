const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  const proj = path.join(home, 'projects', '-Users-test-proj');
  fs.mkdirSync(proj, { recursive: true });
  fs.writeFileSync(
    path.join(proj, 'sess-1.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"s1","cwd":"/Users/test/proj"}',
      '{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"s1","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1000000,"output_tokens":0,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Bash"}]}}',
    ].join('\n')
  );
  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  const claudeJson = path.join(home, 'cj.json');
  fs.writeFileSync(claudeJson, JSON.stringify({ skillUsage: { 'my-skill': { usageCount: 2 } }, pluginUsage: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = claudeJson;
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/overview returns level, tokens, cost and model share', async () => {
  const res = await request(app).get('/api/overview');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  expect(res.body.sessions).toBe(1);
  expect(res.body.tokens).toBe(1000000);
  expect(res.body.topModel).toEqual({ id: 'claude-sonnet-5', share: 1 });
  // 1M input tokens on sonnet-5 @ $3/1M
  expect(res.body.cost.usd).toBeCloseTo(3, 5);
  expect(res.body.cost.estimate).toBe(true);
  expect(res.body.tools).toEqual({ Bash: 1 });
  expect(res.body).toHaveProperty('levelTitle');
  expect(Array.isArray(res.body.daily)).toBe(true);
  expect(Array.isArray(res.body.achievements)).toBe(true);
});

test('GET /api/overview reflects the active agent (Claude by default)', async () => {
  const res = await request(app).get('/api/overview');
  expect(res.body.agent).toBe('claude');
});

test('switching agent to codex makes overview report codex + zeroes Claude-only stats', async () => {
  await request(app).post('/api/config').send({ agent: 'codex' });
  try {
    const res = await request(app).get('/api/overview');
    expect(res.body.agent).toBe('codex');
    // Codex has skills:false / projects:false — these must not borrow Claude's
    // data, but must keep the object shape the frontend reads (else UI shows NaN).
    expect(res.body.ideas).toEqual({ plans: 0, specs: 0, total: 0 });
    expect(res.body.automations).toEqual({ hooks: 0, tasks: 0, total: 0 });
    // topModel, if any sessions exist, is codex — never a claude model.
    if (res.body.topModel) expect(res.body.topModel.id).not.toMatch(/claude/);
  } finally {
    await request(app).post('/api/config').send({ agent: 'claude' });
  }
});

test('GET /api/overview short-circuits when the insights feature is off', async () => {
  await request(app).post('/api/config').send({ features: { insights: false } });
  try {
    const res = await request(app).get('/api/overview');
    expect(res.body.enabled).toBe(false);
    expect(res.body.tokens).toBeUndefined();
  } finally {
    await request(app).post('/api/config').send({ features: { insights: true } });
  }
});

test('GET /api/overview nulls cost when the cost feature is off', async () => {
  await request(app).post('/api/config').send({ features: { cost: false } });
  try {
    const res = await request(app).get('/api/overview');
    expect(res.body.enabled).toBe(true);
    expect(res.body.cost).toBeNull();
  } finally {
    await request(app).post('/api/config').send({ features: { cost: true } });
  }
});
