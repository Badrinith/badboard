const os = require('os');
const path = require('path');
const request = require('supertest');
const express = require('express');

process.env.DASHBOARD_STATE_OVERRIDE = path.join(os.tmpdir(), `usage-route-test-${process.pid}`);

const usageRouter = require('./usage');

const ENV_KEYS = ['OPENAI_ADMIN_KEY', 'OPENAI_API_KEY'];
function clearEnv() { ENV_KEYS.forEach((k) => delete process.env[k]); }

function makeApp() {
  const app = express();
  app.use('/api/usage', usageRouter);
  return app;
}

beforeEach(() => {
  clearEnv();
  usageRouter._resetCache();
});
afterAll(clearEnv);

test('GET /api/usage/openai returns no-key when unconfigured', async () => {
  const res = await request(makeApp()).get('/api/usage/openai');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ connected: false, reason: 'no-key' });
});

test('response is JSON and always has a connected field', async () => {
  const res = await request(makeApp()).get('/api/usage/openai');
  expect(res.type).toMatch(/json/);
  expect(res.body).toHaveProperty('connected');
});
