import { useEffect, useRef } from 'react';
import { useMotionLevel } from '../motion/MotionProvider';

// Per-agent identity for the hero. Tints mirror --claude/--codex/--gemini in
// atlas.css; they are duplicated here because the canvas needs a concrete
// colour string (a CSS var name is not a valid fillStyle).
export const AGENT_META = {
  claude: { name: 'Claude', org: 'Anthropic', mono: 'C', tint: '#F5B33F' },
  codex: { name: 'Codex', org: 'OpenAI', mono: '{}', tint: '#5EE6A8' },
  gemini: { name: 'Gemini', org: 'Google', mono: 'G', tint: '#8B93FF' },
};

export function agentMeta(id) {
  return AGENT_META[id] || AGENT_META.claude;
}

const PARTICLES = 90;

/**
 * Particle Field (#09 from the agent-hero explorations).
 *
 * 90 particles ride concentric elliptical orbits around the centre. The tint is
 * held in a ref rather than an effect dependency, so switching agents recolours
 * the swarm on the very next frame without tearing down the animation loop or
 * reseeding particle positions.
 */
function ParticleField({ tint, animate }) {
  const cvRef = useRef(null);
  const tintRef = useRef(tint);
  tintRef.current = tint;

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || typeof cv.getContext !== 'function') return undefined;
    const ctx = cv.getContext('2d');
    if (!ctx) return undefined; // jsdom / canvas-less environments

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 200;
    let H = 200;

    function fit() {
      const r = cv.getBoundingClientRect();
      W = r.width || 200;
      H = r.height || 200;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    fit();

    // r/s are stored as fractions + radians-per-second so the field looks the
    // same at any canvas size and runs at the same speed on any refresh rate.
    const ps = Array.from({ length: PARTICLES }, () => ({
      a: Math.random() * Math.PI * 2,
      r: 0.16 + Math.random() * 0.34,
      s: 0.25 + Math.random() * 0.75,
      z: Math.random(),
    }));

    function draw(dt) {
      const base = Math.min(W, H);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = tintRef.current;
      for (const p of ps) {
        p.a += p.s * dt;
        const rr = p.r * base;
        const x = W / 2 + Math.cos(p.a) * rr;
        const y = H / 2 + Math.sin(p.a) * rr * 0.6;
        ctx.globalAlpha = 0.3 + p.z * 0.6;
        ctx.beginPath();
        ctx.arc(x, y, 1 + p.z * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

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
    } else {
      draw(0); // reduced motion: one static frame, still on-brand
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [animate]);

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

  return (
    <div className="tile hero" style={{ '--hero-tint': meta.tint }}>
      <div className="k">{meta.name} · {meta.org}</div>
      <div className="herostage">
        <ParticleField tint={meta.tint} animate={animate} />
        <div className="heromono mono">{meta.mono}</div>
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
