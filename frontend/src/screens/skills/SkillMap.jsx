import { useMemo } from 'react';
import { computeLayout, colorForFamily, ringRadii, shortName } from './layout';
import { useMotionLevel } from '../../motion/MotionProvider';

function truncateLabel(name, max = 12) {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/**
 * Only the hub ring (the most-used skills) and the outermost ring get labels:
 * middle rings have no room, and their names are one hover — or one glance at
 * the ranked list beside the map — away.
 */
function labelFor(node, outerRing) {
  if (node.ring === 0) {
    return { x: node.x, y: node.y + node.r + 3.6, anchor: 'middle' };
  }
  if (node.ring !== outerRing) return null;
  const rad = node.ringR + node.r + 3.4;
  const cos = Math.cos(node.angle);
  return {
    x: 50 + cos * rad,
    y: 50 + Math.sin(node.angle) * rad + 1,
    anchor: cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle',
  };
}

/**
 * Radial Hub constellation — direction 01 of /skills-constellation-redesigns.html.
 * The layout is deterministic (labels never jitter); every bit of motion is CSS
 * on top of it: orbit guides sweep, node halos breathe, links carry a pulse.
 */
export default function SkillMap({ skills, links }) {
  const { level } = useMotionLevel();
  const nodes = useMemo(() => computeLayout(skills), [skills]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const families = useMemo(() => Array.from(new Set(skills.map((s) => s.family))).sort(), [skills]);
  const rings = useMemo(() => ringRadii(nodes.length), [nodes.length]);
  const outerRing = rings.length - 1;
  const edges = useMemo(
    () => links.filter((l) => nodeById.has(l.source) && nodeById.has(l.target)),
    [links, nodeById]
  );

  return (
    <div className={`skmap${level === 'off' ? ' skstill' : ''}`}>
      {/* Padded viewBox: outer-ring labels sit beyond the 0..100 node area. */}
      <svg viewBox="-14 -10 128 128" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Skill constellation map">
        {rings.map((r, i) => (
          <circle
            key={`ring-${i}`} className="skorbit" cx="50" cy="50" r={r}
            style={{ animationDuration: `${26 + i * 14}s`, animationDirection: i % 2 ? 'reverse' : 'normal' }}
          />
        ))}
        {edges.map((e, i) => {
          const a = nodeById.get(e.source);
          const b = nodeById.get(e.target);
          return (
            <line
              key={`${e.source}::${e.target}`} className="skedge"
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={a.color} strokeOpacity={Math.min(0.1 + e.weight * 0.07, 0.38)} strokeWidth="0.35"
              style={{ animationDelay: `${-(i % 12) * 0.35}s` }}
            />
          );
        })}
        <g className="skhub">
          <circle className="skhub-glow" cx="50" cy="50" r="9" />
          <text className="skhub-n" x="50" y="49.6" textAnchor="middle">{nodes.length}</text>
          <text className="skhub-l" x="50" y="54" textAnchor="middle">skills</text>
        </g>
        {nodes.map((n, i) => {
          const label = labelFor(n, outerRing);
          return (
            <g key={n.id} className="sknode">
              <title>{`${shortName(n.id)} · ${n.family}`}</title>
              <circle
                className="skhalo" cx={n.x} cy={n.y} r={n.r * 1.8} fill={n.color} fillOpacity="0.14"
                style={{ animationDelay: `${-(i % 9) * 0.5}s` }}
              />
              <circle className="skdot" cx={n.x} cy={n.y} r={n.r} fill={n.color} />
              {label && (
                <text x={label.x} y={label.y} textAnchor={label.anchor} className="sklabel">
                  {truncateLabel(shortName(n.id), 11)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="sklegend">
        {families.map((f) => (
          <span key={f}><i style={{ background: colorForFamily(f, families) }} />{f}</span>
        ))}
      </div>
    </div>
  );
}
