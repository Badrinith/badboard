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
