import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import AgentSwitcher, { AGENTS } from './AgentSwitcher';

test('renders every agent and marks the active one', () => {
  render(<AgentSwitcher active="claude" onSelect={() => {}} />);
  expect(AGENTS.map((a) => a.id)).toEqual(['claude', 'codex', 'gemini']);
  expect(screen.getByRole('button', { name: /Claude/ })).toHaveClass('on');
  expect(screen.getByRole('button', { name: /Codex/ })).not.toHaveClass('on');
});

test('calls onSelect with the agent id', () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  screen.getByRole('button', { name: /Gemini/ }).click();
  expect(onSelect).toHaveBeenCalledWith('gemini');
});
