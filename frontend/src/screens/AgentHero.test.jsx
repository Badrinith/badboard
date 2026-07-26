import { render, act } from '@testing-library/react';
import { test, expect, vi, afterEach } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import AgentHero, { seedParticles, stepParticles, particlePoint, agentMeta } from './AgentHero';

const STATS = {
  sessions: '64', tokens: '50.9', tokenUnit: 'million tokens',
  usage: { value: '24%', label: 'weekly' }, spend: '$0.00', spendNote: 'July spend',
};

function tree(props = {}, motion = 'full') {
  return (
    <MotionProvider initialLevel={motion}>
      <AgentHero agent="claude" {...STATS} {...props} />
    </MotionProvider>
  );
}

function mount(props = {}, motion = 'full') {
  const view = render(tree(props, motion));
  return { ...view, show: (next) => view.rerender(tree(next, motion)) };
}

afterEach(() => { vi.restoreAllMocks(); });

test('stepParticles advances each orbit by speed x elapsed time', () => {
  const ps = [{ a: 0, r: 0.2, s: 2, z: 0 }, { a: 1, r: 0.3, s: 0.5, z: 1 }];
  stepParticles(ps, 0.5);
  expect(ps[0].a).toBeCloseTo(1, 6);
  expect(ps[1].a).toBeCloseTo(1.25, 6);
});

test('orbit position is time-based, so frame rate does not change speed', () => {
  // One 100ms step must land in the same place as ten 10ms steps.
  const slow = [{ a: 0, r: 0.2, s: 3, z: 0 }];
  const fast = [{ a: 0, r: 0.2, s: 3, z: 0 }];
  stepParticles(slow, 0.1);
  for (let i = 0; i < 10; i++) stepParticles(fast, 0.01);
  expect(fast[0].a).toBeCloseTo(slow[0].a, 6);
});

test('angles wrap so they cannot grow without bound', () => {
  const ps = [{ a: 6, r: 0.2, s: 100, z: 0 }];
  for (let i = 0; i < 50; i++) stepParticles(ps, 1);
  expect(ps[0].a).toBeGreaterThanOrEqual(0);
  expect(ps[0].a).toBeLessThan(Math.PI * 2);
});

test('particles sit on an ellipse squashed to 0.6 on the y axis', () => {
  const at = (a) => particlePoint({ a, r: 0.5, z: 0 }, 200, 200);
  expect(at(0).x).toBeCloseTo(200 / 2 + 100, 6);   // rightmost: full radius
  expect(at(Math.PI / 2).y).toBeCloseTo(100 + 60, 6); // bottom: 0.6 x radius
});

test('seedParticles produces 90 particles inside the expected ranges', () => {
  const ps = seedParticles();
  expect(ps).toHaveLength(90);
  for (const p of ps) {
    expect(p.r).toBeGreaterThanOrEqual(0.16);
    expect(p.r).toBeLessThanOrEqual(0.5);
    expect(p.s).toBeGreaterThan(0);
  }
});

test('animated hero paints the field on every frame', () => {
  const frames = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    frames.push(cb); return frames.length;
  });
  const { container } = mount();
  const ctx = container.querySelector('canvas').getContext('2d');

  expect(frames).toHaveLength(1);
  act(() => { frames.shift()(performance.now() + 16); });
  expect(ctx.countOf('arc')).toBe(90);
  expect(ctx.countOf('clearRect')).toBe(1);
  // and it keeps going
  act(() => { frames.shift()(performance.now() + 32); });
  expect(ctx.countOf('arc')).toBe(180);
});

// Regression: the static frame used to be painted once at mount, then wiped by
// the very next fit() — assigning canvas.width clears the bitmap — leaving a
// blank hero for anyone with reduced motion on.
test('reduced motion paints a static frame and repaints it after a resize', () => {
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  const { container } = mount({}, 'off');
  const ctx = container.querySelector('canvas').getContext('2d');

  expect(raf).not.toHaveBeenCalled(); // no loop running
  const afterMount = ctx.countOf('arc');
  expect(afterMount).toBe(90);

  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(ctx.countOf('arc')).toBe(afterMount + 90);
  // the refit really did reset the bitmap, and the repaint followed it
  expect(ctx.countOf('setTransform')).toBe(2);
});

// Regression: with motion off nothing repaints on an agent switch — the field
// effect only re-runs on `animate`/`tintRef`, both stable — so the hero kept the
// previous agent's colour until the next resize happened to refit the canvas.
test('reduced motion recolours the static field when the agent switches', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  const { container, show } = mount({}, 'off');
  const ctx = container.querySelector('canvas').getContext('2d');

  const afterMount = ctx.countOf('arc');
  expect(afterMount).toBe(90);
  expect(ctx.fillStyle).toBe('#F5B33F');

  act(() => { show({ agent: 'codex' }); });
  expect(ctx.countOf('arc')).toBe(afterMount + 90); // repainted, no resize needed
  expect(ctx.fillStyle).toBe('#5EE6A8');

  act(() => { show({ agent: 'gemini' }); });
  expect(ctx.countOf('arc')).toBe(afterMount + 180);
  expect(ctx.fillStyle).toBe('#8B93FF');

  // ...and re-rendering with the same agent does not queue a redundant repaint
  act(() => { show({ agent: 'gemini', sessions: '65' }); });
  expect(ctx.countOf('arc')).toBe(afterMount + 180);
});

// Regression: where @property is unsupported an unregistered custom property
// computes to its literal token, so --hero-tint reads back as the string
// "var(--amber)" — an invalid fillStyle that paints every particle black. jsdom
// resolves custom properties exactly that way, so this is the real fallback.
test('an unsubstituted var() tint is rejected in favour of the last good colour', () => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  const { container, show } = mount({ agent: 'codex' }, 'off');
  const ctx = container.querySelector('canvas').getContext('2d');
  expect(ctx.fillStyle).toBe('#5EE6A8');

  // Claude's tint is `var(--amber)`; unsubstituted it must not reach fillStyle.
  act(() => { show({ agent: 'claude' }); });
  expect(ctx.fillStyle).not.toContain('var(');
  expect(ctx.fillStyle).toBe('#5EE6A8');
});

test('the monogram is hidden from assistive tech, the agent name is not', () => {
  const { container, getByText } = mount();
  expect(container.querySelector('.heromono')).toHaveAttribute('aria-hidden', 'true');
  expect(container.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true');
  expect(getByText('Claude · Anthropic')).toBeInTheDocument();
});

test('Claude tracks the user accent via --amber; other agents are fixed brand colours', () => {
  // Regression: hardcoding #F5B33F here shadowed the accent chosen in Settings,
  // which App.applyAccent applies by overriding --amber on the root.
  expect(agentMeta('claude').tint).toBe('var(--amber)');
  expect(agentMeta('codex').tint).toBe('#5EE6A8');
  expect(agentMeta('gemini').tint).toBe('#8B93FF');
  expect(agentMeta('nope')).toBe(agentMeta('claude'));
});
