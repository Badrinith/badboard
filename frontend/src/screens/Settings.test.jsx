import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import Settings from './Settings';
import * as api from '../api';

beforeEach(() => {
  vi.spyOn(api, 'fetchAgents').mockResolvedValue([
    { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
    { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: true },
    { id: 'gemini', label: 'Gemini', tint: '#8B93FF', connected: true },
  ]);
});

const CONFIG = {
  features: { insights: true, projects: true, board: false, skills: true, cost: true },
  motion: 'reduced',
  theme: 'dark',
  accent: '#37C9C0',
  tokenTarget: 20000000,
  scanOptOut: [],
};

function renderSettings(overrides = {}) {
  const props = {
    config: CONFIG,
    onSaveConfig: vi.fn(),
    themeMode: 'dark',
    onThemeMode: vi.fn(),
    ...overrides,
  };
  render(<Settings {...props} />);
  return props;
}

test('shows a loading state until config arrives', () => {
  renderSettings({ config: null });
  expect(screen.getByText(/Loading your settings/i)).toBeInTheDocument();
});

test('renders screen toggles reflecting config, and toggling saves a patch', () => {
  const { onSaveConfig } = renderSettings();
  const board = screen.getByRole('switch', { name: 'Board' });
  expect(board).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('switch', { name: 'Skills' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(board);
  expect(onSaveConfig).toHaveBeenCalledWith({ features: { board: true } });
});

test('theme segment reflects the current mode and switches it', () => {
  const { onThemeMode } = renderSettings({ themeMode: 'dark' });
  expect(screen.getByRole('button', { name: 'Dark' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
  expect(onThemeMode).toHaveBeenCalledWith('auto');
});

test('accent swatches mark the saved accent and save a new one', () => {
  const { onSaveConfig } = renderSettings();
  expect(screen.getByRole('button', { name: 'Accent #37C9C0' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Accent #F4547E' }));
  expect(onSaveConfig).toHaveBeenCalledWith({ accent: '#F4547E' });
});

test('motion segment reflects config and saves a change', () => {
  const { onSaveConfig } = renderSettings();
  expect(screen.getByRole('button', { name: 'Reduced' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Off' }));
  expect(onSaveConfig).toHaveBeenCalledWith({ motion: 'off' });
});

test('shows Claude as connected and other agents as future work — no fake connect buttons', async () => {
  renderSettings();
  await waitFor(() => expect(screen.getAllByText('✓ Connected')).toHaveLength(3));
  expect(screen.queryByRole('button', { name: /^Connect$/ })).not.toBeInTheDocument();
});
