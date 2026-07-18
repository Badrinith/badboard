import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import AgentSwitcher from './AgentSwitcher';
import * as api from '../api';

beforeEach(() => {
  vi.spyOn(api, 'fetchAgents').mockResolvedValue([
    { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
    { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: false },
    { id: 'gemini', label: 'Gemini', tint: '#8B93FF', connected: true },
  ]);
});

test('renders all three agents after fetch', async () => {
  render(<AgentSwitcher active="claude" onSelect={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: /Gemini/ })).toBeInTheDocument());
  expect(screen.getAllByRole('button')).toHaveLength(3);
});

test('active agent has "on" class', async () => {
  render(<AgentSwitcher active="claude" onSelect={vi.fn()} />);
  await waitFor(() => screen.getByRole('button', { name: /Claude/ }));
  expect(screen.getByRole('button', { name: /Claude/ })).toHaveClass('on');
});

test('disconnected agent has "soon" class', async () => {
  render(<AgentSwitcher active="claude" onSelect={vi.fn()} />);
  await waitFor(() => screen.getByRole('button', { name: /Codex/ }));
  expect(screen.getByRole('button', { name: /Codex/ })).toHaveClass('soon');
});

test('clicking connected agent calls onSelect', async () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  await waitFor(() => screen.getByRole('button', { name: /Gemini/ }));
  fireEvent.click(screen.getByRole('button', { name: /Gemini/ }));
  expect(onSelect).toHaveBeenCalledWith('gemini');
});

test('clicking disconnected agent does not call onSelect', async () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  await waitFor(() => screen.getByRole('button', { name: /Codex/ }));
  fireEvent.click(screen.getByRole('button', { name: /Codex/ }));
  expect(onSelect).not.toHaveBeenCalled();
});
