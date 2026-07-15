import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Collection from './Collection';

test('renders caught and uncaught cards', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          skills: [
            { id: 'used-skill', type: 'skill', caught: true, usageCount: 5, lastUsedAt: 1, rarity: 'rare' },
            { id: 'unused-skill', type: 'skill', caught: false, usageCount: 0, lastUsedAt: null, rarity: 'uncaught' },
          ],
          plugins: [],
        }),
    })
  );

  render(<Collection />);
  await waitFor(() => expect(screen.getByText('used-skill')).toBeInTheDocument());
  expect(screen.getByText('5× used')).toBeInTheDocument();
  expect(screen.getByText('Not yet caught')).toBeInTheDocument();
});
