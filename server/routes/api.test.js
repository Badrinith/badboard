const fs = require('fs');
const os = require('os');
const path = require('path');

let app;
let claudeHome;

beforeAll(() => {
  claudeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  const projectDir = path.join(claudeHome, 'projects', '-Users-test-proj');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, 'sess-1.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}',
      '{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-1","cwd":"/Users/test/proj","message":{"usage":{"input_tokens":10,"output_tokens":10,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}',
    ].join('\n')
  );

  fs.writeFileSync(
    path.join(claudeHome, '..', 'claude.json'),
    JSON.stringify({ skillUsage: { 'my-skill': { usageCount: 2, lastUsedAt: 1 } }, pluginUsage: {} })
  );

  fs.mkdirSync(path.join(claudeHome, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(claudeHome, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = claudeHome;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(claudeHome, '..', 'claude.json');

  jest.resetModules();
  app = require('../index');
});

afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
});

const request = require('supertest');

test('GET /api/summary returns totals, level, and mascot state', async () => {
  const res = await request(app).get('/api/summary');
  expect(res.status).toBe(200);
  expect(res.body.sessions).toBe(1);
  expect(res.body.tokens).toBe(20);
  expect(res.body).toHaveProperty('level');
  expect(res.body).toHaveProperty('mascotState');
});

test('GET /api/projects returns per-project aggregates', async () => {
  const res = await request(app).get('/api/projects');
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(1);
  expect(res.body[0].projectDir).toBe('/Users/test/proj');
});

test('GET /api/skills returns skill and plugin catalogs', async () => {
  const res = await request(app).get('/api/skills');
  expect(res.status).toBe(200);
  expect(res.body.skills.find((s) => s.id === 'my-skill')).toBeTruthy();
});

test('GET /api/timeline returns wrapped stats and achievements', async () => {
  const res = await request(app).get('/api/timeline?range=all');
  expect(res.status).toBe(200);
  expect(res.body.wrapped.totalSessions).toBe(1);
  expect(Array.isArray(res.body.achievements)).toBe(true);
});
