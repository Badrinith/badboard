const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
let repo;

beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));

  // a real-looking project the session touched
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'myrepo-'));
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));

  const proj = path.join(home, 'projects', '-Users-test');
  fs.mkdirSync(proj, { recursive: true });
  fs.writeFileSync(
    path.join(proj, 's.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"s1","cwd":"/Users/test"}',
      JSON.stringify({
        type: 'assistant', timestamp: '2026-07-01T10:00:05.000Z', sessionId: 's1', cwd: '/Users/test',
        message: {
          model: 'claude-sonnet-5',
          usage: { input_tokens: 1000000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
          content: [{ type: 'tool_use', name: 'Edit', input: { file_path: path.join(repo, 'src', 'a.js') } }],
        },
      }),
    ].join('\n')
  );

  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  const cj = path.join(home, 'cj.json');
  fs.writeFileSync(cj, JSON.stringify({ skillUsage: {}, pluginUsage: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = cj;
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/projects discovers the touched repo with stack, edits and cost', async () => {
  const res = await request(app).get('/api/projects');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  const p = res.body.projects.find((x) => x.root === repo);
  expect(p).toBeTruthy();
  expect(p.name).toBe(path.basename(repo));
  expect(p.edits).toBe(1);
  expect(p.stack).toEqual(['Node', 'React']);
  expect(p.preview).toBe('chart');
  expect(p.sessions).toBe(1);
  expect(p.cost).toBeCloseTo(3, 5); // 1M sonnet-5 input @ $3/1M
  expect(p.statusSource).toBe('auto');
});

test('POST /api/projects/override pins a manual status and persists it', async () => {
  const res = await request(app).post('/api/projects/override').send({ id: repo, status: 'shipped' });
  expect(res.status).toBe(200);
  const p = res.body.projects.find((x) => x.root === repo);
  expect(p.status).toBe('shipped');
  expect(p.statusSource).toBe('manual');

  const again = await request(app).get('/api/projects');
  expect(again.body.projects.find((x) => x.root === repo).status).toBe('shipped');
});

test('POST /api/projects/override rejects an unknown status', async () => {
  const res = await request(app).post('/api/projects/override').send({ id: repo, status: 'bogus' });
  expect(res.status).toBe(400);
});

test('GET /api/projects nulls per-project cost when the cost feature is off', async () => {
  await request(app).post('/api/config').send({ features: { cost: false } });
  try {
    const res = await request(app).get('/api/projects');
    const p = res.body.projects.find((x) => x.root === repo);
    expect(p.cost).toBeNull();
  } finally {
    await request(app).post('/api/config').send({ features: { cost: true } });
  }
});
