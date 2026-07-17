import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import NavRail, { SCREENS } from './NavRail';

// NOTE: each nav button's textContent is "Overview1" (label + keyboard hint),
// so an exact getByText('Overview') will NOT match it. Query by role + regex.
test('renders all five screens in order and marks the active one', () => {
  render(<NavRail active="board" onNavigate={() => {}} />);
  expect(SCREENS.map((s) => s.id)).toEqual(['overview', 'projects', 'board', 'skills', 'settings']);
  ['Overview', 'Projects', 'Board', 'Skills', 'Settings'].forEach((l) =>
    expect(screen.getByRole('button', { name: new RegExp(l) })).toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: /Board/ })).toHaveClass('on');
});

test('hides a screen disabled by a feature toggle', () => {
  render(<NavRail active="overview" onNavigate={() => {}} enabled={{ board: false }} />);
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Overview/ })).toBeInTheDocument();
});

test('calls onNavigate with the screen id', () => {
  const onNavigate = vi.fn();
  render(<NavRail active="overview" onNavigate={onNavigate} />);
  screen.getByRole('button', { name: /Skills/ }).click();
  expect(onNavigate).toHaveBeenCalledWith('skills');
});

test('hides disabled screens but keeps stable keyboard hints', () => {
  render(<NavRail active="overview" onNavigate={() => {}} enabled={{ board: false }} />);
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
  // Skills is 4th in SCREENS; its hint must stay "4" even with Board hidden.
  expect(screen.getByRole('button', { name: /Skills/ }).textContent).toContain('4');
  expect(screen.getByRole('button', { name: /Settings/ }).textContent).toContain('5');
});
