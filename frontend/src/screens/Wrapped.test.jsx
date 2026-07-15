import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Wrapped from './Wrapped';

test('renders the first recap card with total sessions', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          wrapped: {
            totalSessions: 42,
            totalTokens: 123456,
            topSkill: { name: 'systematic-debugging', count: 7 },
            topProject: { projectDir: '/Users/me/proj' },
            longestSession: null,
            busiestDay: { date: '2026-07-01', count: 5 },
          },
          achievements: [],
        }),
    })
  );

  render(<Wrapped />);
  await waitFor(() => expect(screen.getByText('42')).toBeInTheDocument());
  expect(screen.getByText('Total sessions')).toBeInTheDocument();
});
