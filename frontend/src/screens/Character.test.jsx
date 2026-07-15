import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Character from './Character';

test('renders level, XP progress, achievements, and quest log', async () => {
  global.fetch = vi.fn((url) => {
    if (url.includes('/api/summary')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ level: 4, xp: 350, xpForNextLevel: 900 }),
      });
    }
    if (url.includes('/api/projects')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([{ projectDir: '/a', status: 'active', sessionCount: 5 }]),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          achievements: [{ id: 'skill_collector', name: 'Skill Collector', description: 'x', unlocked: true }],
        }),
    });
  });

  render(<Character />);
  await waitFor(() => expect(screen.getByText('Level 4')).toBeInTheDocument());
  expect(screen.getByText('Skill Collector')).toBeInTheDocument();
  expect(screen.getByText('/a')).toBeInTheDocument();
});
