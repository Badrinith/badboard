import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchProjects, saveProjectStatus } from '../api';
import { useMotionLevel } from '../motion/MotionProvider';

const STATUS_CLASS = { shipped: 's-ship', prep: 's-prep', building: 's-build', reference: 's-ref' };
const STATUS_LABEL = { shipped: '✓ shipped', prep: '◐ prep', building: '● building', reference: '○ reference' };
const NEXT_STATUS = { building: 'prep', prep: 'shipped', shipped: 'reference', reference: 'building' };

const ICON = { map: '📍', chart: '📊', list: '📋', bar: '📟', grid: '🧩' };

function Preview({ kind }) {
  if (kind === 'map') return <div className="fx-map" />;
  if (kind === 'bar') return <div className="fx-bar" />;
  if (kind === 'chart') {
    return (
      <div className="fx-chart">
        {[40, 65, 50, 80, 70, 95].map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}
      </div>
    );
  }
  if (kind === 'list') {
    return (
      <div className="fx-list">
        {[70, 100, 80, 60].map((w, i) => <u key={i} style={{ width: `${w}%` }} />)}
      </div>
    );
  }
  return <div className="fx-grid"><u /><u /><u /><u /></div>;
}

function fmt(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export default function Projects() {
  const [data, setData] = useState(null);
  const { level } = useMotionLevel();
  const animate = level !== 'off';

  useEffect(() => { fetchProjects().then(setData).catch(() => setData(null)); }, []);

  async function cycle(p) {
    try {
      setData(await saveProjectStatus({ id: p.id, status: NEXT_STATUS[p.status] || 'building' }));
    } catch (e) {
      /* leave as-is on failure */
    }
  }

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Portfolio</div>
        <h1>Projects</h1>
        <p>Discovered from the files you've actually worked on. Click a status to change it.</p>
      </div>
    </div>
  );

  if (!data) return <>{head}<p className="mut">Discovering your projects…</p></>;
  if (data.enabled === false) return <>{head}<p className="mut">Projects are turned off in Settings.</p></>;
  if (!data.projects.length) {
    return <>{head}<p className="mut">No projects discovered yet — they appear once an agent edits files in them.</p></>;
  }

  const max = Math.max(...data.projects.map((p) => p.edits), 1);

  return (
    <>
      {head}
      <div className="pgrid">
        {data.projects.map((p) => {
          const card = (
            <>
              <div className="shots"><div className="shot"><div className="bar"><i /><i /><i /></div><Preview kind={p.preview} /></div></div>
              <div className="pbody">
                <div className="top">
                  <div className="picon">{ICON[p.preview] || '🧩'}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3>{p.name}</h3>
                    <div className="path">{p.root.replace(/^\/Users\/[^/]+/, '~')}</div>
                  </div>
                  <button
                    className={`status ${STATUS_CLASS[p.status] || 's-ref'}`}
                    onClick={() => cycle(p)}
                    title={p.statusSource === 'manual' ? 'Set by you — click to change' : 'Auto from recency — click to pin'}
                  >
                    {STATUS_LABEL[p.status] || p.status}
                  </button>
                </div>
                <div className="stack">
                  {p.stack.length
                    ? p.stack.map((s) => <span className="chip" key={s}>{s}</span>)
                    : <span className="chip">unknown stack</span>}
                </div>
                <div className="pbar"><i style={{ width: `${Math.round((p.edits / max) * 100)}%`, background: 'linear-gradient(90deg,var(--teal),var(--amber))' }} /></div>
                <div className="pmeta">
                  <span className="agtag"><span className="d" style={{ background: 'var(--claude)' }} />Claude</span>
                  <span>{p.edits} edits · {fmt(p.tokens)}{p.cost != null ? ` · $${p.cost.toFixed(2)}` : ''}</span>
                </div>
              </div>
            </>
          );
          return animate ? (
            <motion.div key={p.id} className="pcard" whileHover={{ y: -4 }}>{card}</motion.div>
          ) : (
            <div key={p.id} className="pcard">{card}</div>
          );
        })}
      </div>
    </>
  );
}
