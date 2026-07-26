import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import TopBar from './TopBar';

test('renders the agent switcher, gauge percent and command hint', () => {
  render(<TopBar agent="claude" onAgent={() => {}} usage={{ percent: 62, label: 'weekly' }} onToggleTheme={() => {}} />);
  expect(screen.getByRole('button', { name: /Claude/ })).toBeInTheDocument();
  expect(screen.getByText('62%')).toBeInTheDocument();
  expect(screen.getByText('⌘K')).toBeInTheDocument();
});

test('theme button calls onToggleTheme', () => {
  const onToggleTheme = vi.fn();
  render(<TopBar agent="claude" onAgent={() => {}} usage={{ percent: 10, label: 'weekly' }} onToggleTheme={onToggleTheme} />);
  screen.getByLabelText('Toggle theme').click();
  expect(onToggleTheme).toHaveBeenCalled();
});
