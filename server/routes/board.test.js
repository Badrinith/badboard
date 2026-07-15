const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'm.md'), '# C\n## 🔴 Blocking\n- Fix signing\n');
  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  fs.writeFileSync(path.join(home, '..', path.basename(home) + '.claude.json'), '{}');

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(home, '..', path.basename(home) + '.claude.json');
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/board returns columns and counts', async () => {
  const res = await request(app).get('/api/board');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  expect(res.body.columns.next.some((c) => c.title.includes('Fix signing'))).toBe(true);
});

test('POST /api/board/override moves a card and persists', async () => {
  const board = (await request(app).get('/api/board')).body;
  const card = board.columns.next[0];
  const res = await request(app).post('/api/board/override').send({ id: card.id, column: 'inprogress' });
  expect(res.status).toBe(200);
  expect(res.body.columns.inprogress.some((c) => c.id === card.id)).toBe(true);
});

test('GET /api/config exposes feature toggles', async () => {
  const res = await request(app).get('/api/config');
  expect(res.body.features.board).toBe(true);
});

test('POST /api/board/override short-circuits when board feature is disabled', async () => {
  await request(app).post('/api/config').send({ features: { board: false } });
  try {
    const res = await request(app).post('/api/board/override').send({ id: 'whatever', column: 'inprogress' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      enabled: false,
      columns: { backlog: [], next: [], inprogress: [], done: [] },
      counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
    });
  } finally {
    await request(app).post('/api/config').send({ features: { board: true } });
  }
});
