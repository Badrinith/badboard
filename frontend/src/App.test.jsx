import { render, screen } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import App from './App';

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
  );
});

test('renders nav with all four screen labels', () => {
  render(<App />);
  expect(screen.getByText('Home')).toBeInTheDocument();
  expect(screen.getByText('Wrapped')).toBeInTheDocument();
  expect(screen.getByText('Character')).toBeInTheDocument();
  expect(screen.getByText('Collection')).toBeInTheDocument();
});
