import { useEffect, useState } from 'react';
import { fetchSkills } from '../api';
import SkillMap from './skills/SkillMap';
import { colorForFamily } from './skills/layout';

function shortName(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? id : id.slice(idx + 1);
}

export default function Skills() {
  const [data, setData] = useState(null);

  useEffect(() => { fetchSkills().then(setData).catch(() => setData(null)); }, []);

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Capabilities</div>
        <h1>Skills</h1>
        <p>The skills you actually reach for — mapped by family, ranked by use, tied to where you used them.</p>
      </div>
    </div>
  );

  if (!data) return <>{head}<p className="mut">Mapping your skills…</p></>;
  if (data.enabled === false) return <>{head}<p className="mut">Skills are turned off in Settings.</p></>;

  const caught = data.skills.filter((s) => s.caught).sort((a, b) => b.usageCount - a.usageCount);
  if (!caught.length) {
    return <>{head}<p className="mut">No skills used yet — they appear here once an agent invokes one.</p></>;
  }

  const max = caught[0].usageCount;

  return (
    <>
      {head}
      <div className="skwrap">
        <SkillMap skills={caught} links={data.links} />
        <div className="sklist">
          <h3>Most used</h3>
          {caught.map((s, i) => (
            <div className="skrow" key={s.id}>
              <span className="rk">{String(i + 1).padStart(2, '0')}</span>
              <span className="rare" style={{ background: colorForFamily(s.family) }} />
              <span className="nm">
                {shortName(s.id)}
                <em>{s.family}{s.usedIn.length ? ` · ${s.usedIn.join(', ')}` : ''}</em>
              </span>
              <span className="bar"><i style={{ width: `${Math.round((s.usageCount / max) * 100)}%` }} /></span>
              <span className="ct">{s.usageCount}×</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
