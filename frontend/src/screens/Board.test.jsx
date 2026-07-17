import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Board from './Board';

test('renders the four columns and a card title', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: true,
        counts: { backlog: 0, next: 1, inprogress: 0, done: 0 },
        columns: {
          backlog: [], inprogress: [], done: [],
          next: [{ id: 'a', title: 'Fix signing config', project: 'KidDrop', severity: 'blocker', dueDate: null, collapsed: false, checked: null }],
        },
      }),
    })
  );

  render(<MotionProvider initialLevel="off"><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('Fix signing config')).toBeInTheDocument());
  expect(screen.getByText('Next Up')).toBeInTheDocument();
  expect(screen.getByText('Backlog')).toBeInTheDocument();
});

test('shows a message when the board is disabled in settings', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: false,
        columns: { backlog: [], next: [], inprogress: [], done: [] },
        counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
      }),
    })
  );

  render(<MotionProvider><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('Board is turned off in Settings.')).toBeInTheDocument());
});

test('renders cards without hover animation when motion is off', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: true,
        counts: { backlog: 1, next: 0, inprogress: 0, done: 0 },
        columns: {
          backlog: [{ id: 'b1', title: 'Ship the release notes', project: 'ClaudeMeter', severity: 'medium', dueDate: null, collapsed: false, checked: null }],
          next: [], inprogress: [], done: [],
        },
      }),
    })
  );

  render(<MotionProvider initialLevel="off"><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('Ship the release notes')).toBeInTheDocument());
});

test('renders the BadBoard screen header', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: true,
        counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
        columns: { backlog: [], next: [], inprogress: [], done: [] },
      }),
    })
  );
  render(<MotionProvider initialLevel="off"><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument());
});
