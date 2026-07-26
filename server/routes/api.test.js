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
      '{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-1","cwd":"/Users/test/proj","message":{"usage":{"input_tokens":10,"output_tokens":10,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Skill","input":{"skill":"alpha-skill"}},{"type":"tool_use","name":"Skill","input":{"skill":"beta-skill"}}]}}',
    ].join('\n')
  );

  fs.writeFileSync(
    path.join(claudeHome, '..', 'claude.json'),
    JSON.stringify({
      skillUsage: {
        'my-skill': { usageCount: 2, lastUsedAt: 1 },
        'alpha-skill': { usageCount: 1, lastUsedAt: 2 },
        'beta-skill': { usageCount: 1, lastUsedAt: 3 },
      },
      pluginUsage: {},
    })
  );

  fs.mkdirSync(path.join(claudeHome, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(claudeHome, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = claudeHome;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(claudeHome, '..', 'claude.json');
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));

  jest.resetModules();
  app = require('../index');
});

afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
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

test('GET /api/skills returns enriched skill and plugin catalogs', async () => {
  const res = await request(app).get('/api/skills');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  const skill = res.body.skills.find((s) => s.id === 'my-skill');
  expect(skill).toBeTruthy();
  expect(skill.family).toBe('personal');
  expect(Array.isArray(skill.usedIn)).toBe(true);
  expect(Array.isArray(res.body.links)).toBe(true);
  expect(res.body.links).toEqual([{ source: 'alpha-skill', target: 'beta-skill', weight: 1 }]);
});

// Regression guard: skill invocations only exist in Claude's session logs, so an
// active agent that records none (codex, gemini) must not empty the constellation.
// Reverting getSkillSessions() to getActiveSessions() would fail this.
test('GET /api/skills still returns links when the active agent records no skills', async () => {
  await request(app).post('/api/config').send({ agent: 'codex' });
  try {
    const res = await request(app).get('/api/skills');
    expect(res.status).toBe(200);
    expect(res.body.links.length).toBeGreaterThan(0);
    expect(res.body.links[0]).toEqual({ source: 'alpha-skill', target: 'beta-skill', weight: 1 });
  } finally {
    await request(app).post('/api/config').send({ agent: 'claude' });
  }
});

test('GET /api/skills returns an empty payload when the feature is off', async () => {
  await request(app).post('/api/config').send({ features: { skills: false } });
  try {
    const res = await request(app).get('/api/skills');
    expect(res.body).toEqual({ enabled: false, skills: [], plugins: [], links: [] });
  } finally {
    await request(app).post('/api/config').send({ features: { skills: true } });
  }
});

test('GET /api/timeline returns wrapped stats and achievements', async () => {
  const res = await request(app).get('/api/timeline?range=all');
  expect(res.status).toBe(200);
  expect(res.body.wrapped.totalSessions).toBe(1);
  expect(Array.isArray(res.body.achievements)).toBe(true);
});
