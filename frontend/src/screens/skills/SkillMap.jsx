import { useMemo } from 'react';
import { computeLayout, colorForFamily, shortName } from './layout';

function truncateLabel(name, max = 12) {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

export default function SkillMap({ skills, links }) {
  const nodes = useMemo(() => computeLayout(skills), [skills]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const families = useMemo(() => Array.from(new Set(skills.map((s) => s.family))).sort(), [skills]);
  const edges = useMemo(
    () => links.filter((l) => nodeById.has(l.source) && nodeById.has(l.target)),
    [links, nodeById]
  );

  return (
    <div className="skmap">
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Skill constellation map">
        {edges.map((e) => {
          const a = nodeById.get(e.source);
          const b = nodeById.get(e.target);
          return (
            <line
              key={`${e.source}::${e.target}`}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={a.color} strokeOpacity={Math.min(0.15 + e.weight * 0.1, 0.5)} strokeWidth="0.4"
            />
          );
        })}
        {nodes.map((n) => (
          <g key={n.id} className="sknode">
            <circle cx={n.x} cy={n.y} r={n.r * 1.7} fill={n.color} fillOpacity="0.15" />
            <circle cx={n.x} cy={n.y} r={n.r * 0.7} fill={n.color} />
            <text x={n.x} y={n.y + n.r + 4} textAnchor="middle" className="sklabel">{truncateLabel(shortName(n.id))}</text>
          </g>
        ))}
      </svg>
      <div className="sklegend">
        {families.map((f) => (
          <span key={f}><i style={{ background: colorForFamily(f, families) }} />{f}</span>
        ))}
      </div>
    </div>
  );
}
