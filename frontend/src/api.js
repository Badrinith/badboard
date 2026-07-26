const BASE = '/api';

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed: ${url}`);
  return res.json();
}

export function fetchSummary() {
  return getJson(`${BASE}/summary`);
}

export function fetchProjects() {
  return getJson(`${BASE}/projects`);
}

export function fetchSkills() {
  return getJson(`${BASE}/skills`);
}

export function fetchTimeline(range = 'all') {
  return getJson(`${BASE}/timeline?range=${range}`);
}

export function fetchBoard() {
  return getJson(`${BASE}/board`);
}

export function fetchConfig() {
  return getJson(`${BASE}/config`);
}

export function fetchAgents() {
  return fetch(`${BASE}/agents`).then((r) => {
    if (!r.ok) throw new Error('agents failed');
    return r.json();
  });
}

export function fetchOverview() {
  return getJson(`${BASE}/overview`);
}

export function fetchOpenAIUsage() {
  return getJson(`${BASE}/usage/openai`);
}

export async function saveBoardOverride(body) {
  const res = await fetch(`${BASE}/board/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('override failed');
  return res.json();
}

export async function saveConfig(patch) {
  const res = await fetch(`${BASE}/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('config update failed');
  return res.json();
}

export async function saveProjectStatus(body) {
  const res = await fetch(`${BASE}/projects/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('status update failed');
  return res.json();
}
