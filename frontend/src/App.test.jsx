import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import App from './App';

function mockFetch(configBody) {
  global.fetch = vi.fn((url) => {
    const u = String(url);
    let body;
    if (u.includes('/api/config')) {
      body = configBody;
    } else if (u.includes('/api/agents')) {
      body = [
        { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
        { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: false },
        { id: 'gemini', label: 'Gemini', tint: '#8B93FF', connected: false },
      ];
    } else {
      // enabled: false here (not true, per the brief snippet) — Overview
      // now genuinely mounts in the fallback test below, and its real data
      // shape needs achievements/tools/daily/xp/etc. that this generic body
      // doesn't provide. Every screen (Board/Skills/Overview) renders its
      // <h1> heading unconditionally before checking `enabled`, so flipping
      // this to false keeps every existing assertion (which only checks
      // headings/nav) passing while avoiding an uncaught TypeError from
      // Overview.jsx reading `d.achievements` off this stub payload.
      body = {
        enabled: false,
        counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
        columns: { backlog: [], next: [], inprogress: [], done: [] },
        skills: [],
        plugins: [],
        links: [],
      };
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });
}

beforeEach(() => {
  mockFetch({ features: {}, motion: 'full', accent: '#F5B33F' });
});

// NOTE: nav buttons read as "Overview1" etc (label + keyboard hint), and the
// active screen also renders an <h1> with the same word — query nav by role.
test('renders the BadBoard shell with all five nav entries and the agent switcher', () => {
  render(<App />);
  ['Overview', 'Projects', 'Board', 'Skills', 'Settings'].forEach((l) =>
    expect(screen.getByRole('button', { name: new RegExp(l) })).toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: /Claude/ })).toBeInTheDocument();
});

// Lands on Board: it is the only screen with a real data source until Phase B.
test('starts on Board and navigates to Skills on click', async () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument();
  screen.getByRole('button', { name: /Skills/ }).click();
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument());
});

test('falls back to the first enabled screen when the active one is hidden', async () => {
  mockFetch({ features: { board: false }, motion: 'full', accent: '#F5B33F' });
  render(<App />);
  // starts on board, but config disables it -> lands on Overview
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
});
