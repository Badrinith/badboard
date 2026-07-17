// frontend/src/theme/useTheme.test.jsx
import { render, screen, act } from '@testing-library/react';
import { test, expect, beforeEach } from 'vitest';
import { useTheme } from './useTheme';

function Probe() {
  const { mode, toggle, setMode } = useTheme('dark');
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <button onClick={toggle}>toggle</button>
      <button onClick={() => setMode('auto')}>auto</button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('applies dark on mount, toggles to light, and auto clears the attribute', () => {
  render(<Probe />);
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(screen.getByTestId('mode').textContent).toBe('dark');

  act(() => screen.getByText('toggle').click());
  expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  expect(localStorage.getItem('badboard.theme')).toBe('light');

  act(() => screen.getByText('auto').click());
  expect(document.documentElement.getAttribute('data-theme')).toBeNull();
});
