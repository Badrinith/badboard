import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Projects from './Projects';

const DATA = {
  enabled: true,
  projects: [
    {
      id: '/Users/x/KidDrop', name: 'KidDrop', root: '/Users/x/KidDrop', edits: 571,
      stack: ['SwiftUI', 'iOS'], preview: 'map', sessions: 4, tokens: 1200000,
      cost: 12.5, lastActiveAt: '2026-07-16T10:00:00.000Z', status: 'building', statusSource: 'auto',
    },
    {
      id: '/Users/x/ClaudeMeter', name: 'ClaudeMeter', root: '/Users/x/ClaudeMeter', edits: 66,
      stack: [], preview: 'grid', sessions: 1, tokens: 5000,
      cost: 0.2, lastActiveAt: '2026-01-01T10:00:00.000Z', status: 'shipped', statusSource: 'manual',
    },
  ],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders a card per project with name, stack and edit count', async () => {
  mock(DATA);
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument());
  expect(screen.getByText('KidDrop')).toBeInTheDocument();
  expect(screen.getByText('ClaudeMeter')).toBeInTheDocument();
  expect(screen.getByText('SwiftUI')).toBeInTheDocument();
  expect(screen.getByText(/571/)).toBeInTheDocument();
});

test('shows an empty state when nothing was discovered', async () => {
  mock({ enabled: true, projects: [] });
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/No projects discovered yet/i)).toBeInTheDocument());
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false, projects: [] });
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});

test('omits the cost suffix when cost estimates are turned off', async () => {
  const noCost = { ...DATA, projects: DATA.projects.map((p) => ({ ...p, cost: null })) };
  mock(noCost);
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('KidDrop')).toBeInTheDocument());
  expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
});
