import { useEffect, useState } from 'react';
import { fetchOverview } from '../api';
import { CountUp } from '../motion/primitives';

function fmtTokens(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1);
  if (n >= 1e6) return (n / 1e6).toFixed(1);
  return String(n);
}
function tokenUnit(n) {
  return n >= 1e9 ? 'B' : n >= 1e6 ? 'M' : '';
}

function Spark({ daily }) {
  if (!daily || !Array.isArray(daily) || daily.length === 0) {
    return (
      <svg className="spark" viewBox="0 0 200 40" preserveAspectRatio="none">
        <text x="100" y="20" textAnchor="middle" fill="var(--dim)" fontSize="12">No data</text>
      </svg>
    );
  }
  const max = Math.max(1, ...daily.map((d) => d.tokens));
  const pts = daily.map((d, i) => {
    const x = daily.length > 1 ? (i / (daily.length - 1)) * 200 : 0;
    const y = 40 - (d.tokens / max) * 34;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = pts[pts.length - 1] || '0,40';
  const [lx, ly] = last.split(',');
  return (
    <svg className="spark" viewBox="0 0 200 40" preserveAspectRatio="none">
      <defs>
        <linearGradient id="ovg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--teal)" stopOpacity=".45" />
          <stop offset="1" stopColor="var(--teal)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.join(' ')} L200,40 L0,40 Z`} fill="url(#ovg)" />
      <polyline points={pts.join(' ')} fill="none" stroke="var(--teal)" strokeWidth="2" />
      <circle cx={lx} cy={ly} r="3" fill="var(--teal)" />
    </svg>
  );
}

export default function Overview() {
  const [d, setD] = useState(null);
  useEffect(() => { fetchOverview().then(setD).catch(() => setD(null)); }, []);

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Mission control</div>
        <h1>Overview</h1>
        <p>Everything you've built — usage, momentum, and what you've unlocked.</p>
      </div>
    </div>
  );

  if (!d) return <>{head}<p className="mut">Reading your history…</p></>;
  if (d.enabled === false) return <>{head}<p className="mut">Insights are turned off in Settings.</p></>;

  const achievements = Array.isArray(d.achievements) ? d.achievements : [];
  const tools = typeof d.tools === 'object' && d.tools !== null ? d.tools : {};
  const pct = d.xpForNextLevel ? Math.min(100, Math.round((d.xp / d.xpForNextLevel) * 100)) : 100;
  const unlocked = achievements.filter((a) => a.unlocked);
  const topTools = Object.entries(tools).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);

  return (
    <>
      {head}
      <div className="bento">
        <div className="tile hero">
          <div className="k">Builder level</div>
          <div className="lvl">
            <span className="big num"><CountUp value={d.level} /></span>
            <div style={{ paddingBottom: 8 }}>
              <div style={{ fontWeight: 700 }}>{d.levelTitle}</div>
              <div className="sub" style={{ margin: 0, color: 'var(--faint)' }}>
                {Math.max(0, d.xpForNextLevel - d.xp).toLocaleString()} XP to Lv {d.level + 1}
              </div>
            </div>
          </div>
          <div className="xpbar"><i style={{ width: `${pct}%` }} /></div>
          <div className="row">
            <div><div className="k">Sessions</div><b className="num"><CountUp value={d.sessions} /></b></div>
            <div><div className="k">Active days</div><b className="num"><CountUp value={d.activeDays} /></b></div>
            {d.cost && <div><div className="k">Est. cost</div><b className="num" title="Estimated from token counts — not a billed amount">${d.cost.usd.toFixed(0)}</b></div>}
          </div>
        </div>

        <div className="tile wide7 ach">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="k">Achievements · {unlocked.length} of {achievements.length} unlocked</div>
          </div>
          <div className="achstrip">
            {/* NOTE: no badge is marked `.new`. computeAchievements has no unlock
                timestamps, so we cannot know which is newest — labelling an
                arbitrary one "NEW" would be fabricated state. Restore the `.new`
                highlight only once achievements carry a real `unlockedAt`. */}
            {achievements.map((a) => (
              <div key={a.id} className={`badge${a.unlocked ? '' : ' locked'}`}>
                <div className="ic">{a.unlocked ? '★' : '☆'}</div>
                <div>
                  <div className="nm">{a.name}</div>
                  <div className="ds">{a.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="tile wide2">
          <div className="k">Tokens</div>
          <div className="v">{fmtTokens(d.tokens)}<small>{tokenUnit(d.tokens)}</small></div>
          <Spark daily={d.daily} />
        </div>
        <div className="tile wide2">
          <div className="k">Streak</div>
          <div className="v"><CountUp value={d.streak} /><small>d</small></div>
          <div className="sub">{d.activeDays} active days</div>
        </div>
        <div className="tile wide3" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="mini-donut" style={{ '--p': Math.round((d.topModel ? d.topModel.share : 0) * 100) }}>
            <b>{Math.round((d.topModel ? d.topModel.share : 0) * 100)}%</b>
          </div>
          <div>
            <div className="k">Top model</div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{d.topModel ? d.topModel.id : '—'}</div>
          </div>
        </div>

        <div className="tile wide3"><div className="k">Ideas discussed</div><div className="v"><CountUp value={d.ideas.total} /></div><div className="sub">{d.ideas.plans} plans · {d.ideas.specs} specs</div></div>
        <div className="tile wide3"><div className="k">Automated</div><div className="v"><CountUp value={d.automations.total} /></div><div className="sub">{d.automations.hooks} hooks · {d.automations.tasks} tasks</div></div>
        <div className="tile wide3"><div className="k">Tool calls</div><div className="v"><CountUp value={d.toolTotal} /></div><div className="sub">{topTools.join(' · ') || '—'}</div></div>
        <div className="tile wide3"><div className="k">Sessions</div><div className="v"><CountUp value={d.sessions} /></div><div className="sub">streak {d.streak}d</div></div>
      </div>
    </>
  );
}
