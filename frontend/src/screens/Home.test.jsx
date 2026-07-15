import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Home from './Home';

test('renders mascot state and today/week stats once loaded', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          mascotState: 'energized',
          streak: 3,
          level: 5,
          todayStats: { sessions: 2, tokens: 100 },
          weekStats: { sessions: 8, tokens: 900 },
        }),
    })
  );

  render(<Home />);
  await waitFor(() => expect(screen.getByText('energized')).toBeInTheDocument());
  expect(screen.getByText('3 days')).toBeInTheDocument();
  expect(screen.getByText('5')).toBeInTheDocument();
});
