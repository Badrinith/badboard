import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import App from './App';

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          enabled: true,
          counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
          columns: { backlog: [], next: [], inprogress: [], done: [] },
          skills: [],
          plugins: [],
          links: [],
        }),
    })
  );
});

// NOTE: nav buttons read as "Overview1" etc (label + keyboard hint), and the
// active screen also renders an <h1> with the same word — query nav by role.
test('renders the Atlas shell with all five nav entries and the agent switcher', () => {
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
