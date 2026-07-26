import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Overview from './Overview';

const DATA = {
  enabled: true,
  level: 24, levelTitle: 'Architect', xp: 2400, xpForNextLevel: 4000,
  sessions: 284, tokens: 2500000000, activeDays: 47, streak: 12,
  cost: { usd: 391.2, estimate: true },
  topModel: { id: 'claude-sonnet-5', share: 0.71 },
  daily: [{ date: '2026-07-01', tokens: 10 }, { date: '2026-07-02', tokens: 40 }],
  tools: { Bash: 40, Read: 2 }, toolTotal: 42,
  ideas: { plans: 20, specs: 11, total: 31 },
  automations: { hooks: 5, tasks: 2, total: 7 },
  achievements: [
    { id: 'night_owl', name: 'Night Owl', description: 'before 5am', unlocked: true },
    { id: 'shipper', name: 'Shipper', description: '5 shipped', unlocked: false },
  ],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders level, title, headline stats and achievements', async () => {
  mock(DATA);
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.getByText('Architect')).toBeInTheDocument();
  expect(screen.getByText('Night Owl')).toBeInTheDocument();
  expect(screen.getByText('Shipper')).toBeInTheDocument();
  expect(screen.getByText(/\$391/)).toBeInTheDocument();
  expect(screen.getByText('claude-sonnet-5')).toBeInTheDocument();
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false });
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});

test('hero shows the active agent monogram, tint and live stats', async () => {
  mock(DATA);
  const { container, rerender } = render(
    <MotionProvider initialLevel="off">
      <Overview agent="claude" usage={{ percent: 62, label: 'weekly' }} openaiUsage={null} />
    </MotionProvider>,
  );
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());

  const hero = container.querySelector('.tile.hero');
  // Claude defers to --amber so a Settings accent still tints the hero.
  expect(hero.style.getPropertyValue('--hero-tint')).toBe('var(--amber)');
  expect(container.querySelector('.heromono').textContent).toBe('C');
  expect(screen.getByText('Claude · Anthropic')).toBeInTheDocument();
  expect(screen.getByText('62%')).toBeInTheDocument();
  // No billing feed outside Codex — an em dash, never a fabricated $0.
  expect(screen.getByText('no billing feed')).toBeInTheDocument();

  rerender(
    <MotionProvider initialLevel="off">
      <Overview agent="codex" usage={{ percent: 20, label: 'weekly' }} openaiUsage={{ connected: true, spendUsd: 3.5, label: 'July spend' }} />
    </MotionProvider>,
  );
  await waitFor(() => expect(container.querySelector('.heromono').textContent).toBe('{}'));
  expect(container.querySelector('.tile.hero').style.getPropertyValue('--hero-tint')).toBe('#5EE6A8');
  expect(screen.getByText('$3.50')).toBeInTheDocument();
});

test('omits the cost stat when cost estimates are turned off', async () => {
  mock({ ...DATA, cost: null });
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.queryByText('Est. cost')).not.toBeInTheDocument();
});
