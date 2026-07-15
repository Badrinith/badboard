import { render, screen } from '@testing-library/react';
import { test, expect } from 'vitest';
import { MotionProvider } from './MotionProvider';
import { CountUp } from './primitives';

test('CountUp renders the final value immediately when motion is off', () => {
  render(
    <MotionProvider initialLevel="off">
      <CountUp value={42} />
    </MotionProvider>
  );
  expect(screen.getByText('42')).toBeInTheDocument();
});
