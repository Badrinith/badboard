const request = require('supertest');
const express = require('express');
const agentsRouter = require('./agents');

const app = express();
app.use(express.json());
app.use('/api/agents', agentsRouter);

test('GET /api/agents returns array of 3 adapters', async () => {
  const res = await request(app).get('/api/agents');
  expect(res.status).toBe(200);
  expect(Array.isArray(res.body)).toBe(true);
  expect(res.body).toHaveLength(3);
});

test('each agent has required fields', async () => {
  const res = await request(app).get('/api/agents');
  for (const agent of res.body) {
    expect(typeof agent.id).toBe('string');
    expect(typeof agent.label).toBe('string');
    expect(typeof agent.tint).toBe('string');
    expect(typeof agent.connected).toBe('boolean');
    expect(typeof agent.capabilities).toBe('object');
    expect(typeof agent.active).toBe('boolean');
  }
});

test('exactly one agent is active', async () => {
  const res = await request(app).get('/api/agents');
  const activeAgents = res.body.filter((a) => a.active);
  expect(activeAgents).toHaveLength(1);
});

test('agent ids are claude, codex, gemini', async () => {
  const res = await request(app).get('/api/agents');
  expect(res.body.map((a) => a.id)).toEqual(['claude', 'codex', 'gemini']);
});
