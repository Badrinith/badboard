import { useEffect, useLayoutEffect, useRef } from 'react';
import { useMotionLevel } from '../motion/MotionProvider';

// Per-agent identity for the hero. `tint` is a CSS value, not a literal colour:
// Claude rides --amber so a custom accent picked in Settings still tints the
// hero (App.applyAccent writes --amber on the root). Codex/Gemini have no
// user-facing accent, so they carry their brand colour directly.
export const AGENT_META = {
  claude: { name: 'Claude', org: 'Anthropic', mono: 'C', tint: 'var(--amber)' },
  codex: { name: 'Codex', org: 'OpenAI', mono: '{}', tint: '#5EE6A8' },
  gemini: { name: 'Gemini', org: 'Google', mono: 'G', tint: '#8B93FF' },
};

export function agentMeta(id) {
  return AGENT_META[id] || AGENT_META.claude;
}

const PARTICLES = 90;
const TWO_PI = Math.PI * 2;

/** Seed the field. `r` is a fraction of the canvas, `s` is radians/second. */
export function seedParticles(n = PARTICLES, rand = Math.random) {
  return Array.from({ length: n }, () => ({
    a: rand() * TWO_PI,
    r: 0.16 + rand() * 0.34,
    s: 0.25 + rand() * 0.75,
    z: rand(),
  }));
}

/**
 * Advance every particle along its orbit. Pure and time-based, so the field
 * runs at the same visual speed on a 60 Hz and a 120 Hz display. Mutates in
 * place (called once per frame) and returns the same array for convenience.
 */
export function stepParticles(ps, dt) {
  for (const p of ps) {
    p.a = (p.a + p.s * dt) % TWO_PI;
  }
  return ps;
}

/** Screen-space position of a particle on an ellipse (y squashed to 0.6). */
export function particlePoint(p, w, h) {
  const rr = p.r * Math.min(w, h);
  return { x: w / 2 + Math.cos(p.a) * rr, y: h / 2 + Math.sin(p.a) * rr * 0.6 };
}

/**
 * Particle Field (#09 from the agent-hero explorations).
 *
 * 90 particles ride concentric elliptical orbits around the centre. The tint is
 * read from a ref rather than an effect dependency, so switching agents (or
 * changing the accent) recolours the swarm on the very next frame without
 * tearing down the animation loop or reseeding particle positions.
 */
function ParticleField({ tintRef, animate, agent }) {
  const cvRef = useRef(null);
  const drawRef = useRef(null);
  const paintedAgent = useRef(agent);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || typeof cv.getContext !== 'function') return undefined;
    const ctx = cv.getContext('2d');
    if (!ctx) return undefined; // canvas-less environments

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 200;
    let H = 200;
    const ps = seedParticles();

    function draw(dt) {
      stepParticles(ps, dt);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = tintRef.current;
      for (const p of ps) {
        const { x, y } = particlePoint(p, W, H);
        ctx.globalAlpha = 0.3 + p.z * 0.6;
        ctx.beginPath();
        ctx.arc(x, y, 1 + p.z * 1.6, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    drawRef.current = draw;

    function fit() {
      const r = cv.getBoundingClientRect();
      W = r.width || 200;
      H = r.height || 200;
      // Assigning width/height wipes the bitmap AND the transform, so the
      // static (reduced-motion) field must be repainted right here — the rAF
      // loop is not running to do it on the next frame.
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!animate) draw(0);
    }
    fit();

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(cv);
    window.addEventListener('resize', fit);

    let raf = 0;
    if (animate) {
      let prev = performance.now();
      const loop = (now) => {
        // Clamp dt so a backgrounded tab does not teleport every orbit forward.
        const dt = Math.min((now - prev) / 1000, 0.05);
        prev = now;
        draw(dt);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', fit);
      drawRef.current = null;
    };
  }, [animate, tintRef]);

  // With motion off there is no rAF loop to pick up a new tint, and the effect
  // above does not re-run on an agent switch (`tintRef` is stable, `animate`
  // unchanged) — so the field would keep the previous agent's colour until the
  // next resize. Repaint the static frame explicitly instead. The mount paint
  // is already done by fit(), hence the last-painted-agent guard.
  useEffect(() => {
    if (animate) return;
    if (paintedAgent.current === agent) return;
    paintedAgent.current = agent;
    drawRef.current?.(0);
  }, [animate, agent]);

  return <canvas ref={cvRef} className="herofield" aria-hidden="true" />;
}

function Stat({ label, value, unit, tint }) {
  return (
    <div>
      <div className="k">{label}</div>
      <div className={`sv num${tint ? ' tint' : ''}`}>{value}</div>
      {unit ? <div className="su">{unit}</div> : null}
    </div>
  );
}

/**
 * Overview hero: agent monogram inside a live particle field, with the four
 * headline stats for the active agent underneath.
 */
export default function AgentHero({ agent, sessions, tokens, tokenUnit, usage, spend, spendNote }) {
  const meta = agentMeta(agent);
  const { level } = useMotionLevel();
  const reduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate = level !== 'off' && !reduced;

  const tileRef = useRef(null);
  const tintRef = useRef('#F5B33F');
  // Resolve --hero-tint off the tile itself, not the root: it is declared on
  // .tile.hero and may be `var(--amber)`, which only substitutes in that
  // context. Runs after every render, so an accent or theme change lands in
  // the ref and the very next animation frame paints the new colour.
  useLayoutEffect(() => {
    const el = tileRef.current;
    if (!el || typeof getComputedStyle !== 'function') return;
    const v = getComputedStyle(el).getPropertyValue('--hero-tint').trim();
    // Where @property is unsupported, an unregistered custom property computes
    // to its literal token — so this can come back as the string "var(--amber)",
    // which is an invalid fillStyle and paints the particles black. Keep the
    // last known-good colour rather than poisoning the ref.
    if (v && !v.startsWith('var(')) tintRef.current = v;
  });

  return (
    <div className="tile hero" ref={tileRef} style={{ '--hero-tint': meta.tint }}>
      <div className="k">{meta.name} · {meta.org}</div>
      <div className="herostage">
        <ParticleField tintRef={tintRef} animate={animate} agent={agent} />
        {/* Decorative: the agent is already named in the label above, and a
            screen reader announcing "{}" is noise. */}
        <div className="heromono mono" aria-hidden="true">{meta.mono}</div>
      </div>
      <div className="herostats">
        <Stat label="Sessions" value={sessions} />
        <Stat label="Tokens" value={tokens} unit={tokenUnit} tint />
        <Stat label="Usage" value={usage.value} unit={usage.label} />
        <Stat label="Spend" value={spend} unit={spendNote} />
      </div>
    </div>
  );
}
