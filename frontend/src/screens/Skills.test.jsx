import { render, screen, waitFor, within } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Skills from './Skills';

const DATA = {
  enabled: true,
  skills: [
    { id: 'superpowers:brainstorming', type: 'skill', caught: true, usageCount: 4, lastUsedAt: 1, rarity: 'rare', family: 'superpowers', usedIn: ['BadBoard'] },
    { id: 'init', type: 'skill', caught: true, usageCount: 1, lastUsedAt: 1, rarity: 'common', family: 'personal', usedIn: [] },
    { id: 'superpowers:systematic-debugging', type: 'skill', caught: false, usageCount: 0, lastUsedAt: null, rarity: 'uncaught', family: 'superpowers', usedIn: [] },
  ],
  plugins: [],
  links: [{ source: 'superpowers:brainstorming', target: 'init', weight: 1 }],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders the ranked list with only caught skills, most-used first', async () => {
  mock(DATA);
  render(<Skills />);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument());

  const list = screen.getByText('Most used').closest('.sklist');
  expect(within(list).getByText('brainstorming')).toBeInTheDocument();
  expect(within(list).getByText('init')).toBeInTheDocument();
  expect(within(list).queryByText('systematic-debugging')).not.toBeInTheDocument();
  expect(within(list).getByText('4×')).toBeInTheDocument();
});

test('shows an empty state when no skills have been used', async () => {
  mock({ enabled: true, skills: [], plugins: [], links: [] });
  render(<Skills />);
  await waitFor(() => expect(screen.getByText(/No skills used yet/i)).toBeInTheDocument());
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false, skills: [], plugins: [], links: [] });
  render(<Skills />);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});
