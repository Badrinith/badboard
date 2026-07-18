import { useEffect, useState } from 'react';
import { fetchAgents } from '../api';

// Accent hexes are the prototype's own swatch values (atlas-prototype.html line 414).
const ACCENTS = ['#F5B33F', '#37C9C0', '#8B93FF', '#4ADE80', '#F4547E'];
const SCREEN_TOGGLES = [
  { key: 'insights', label: 'Overview', desc: 'Stats, achievements, momentum' },
  { key: 'projects', label: 'Projects', desc: 'Portfolio with previews' },
  { key: 'board', label: 'Board', desc: 'Kanban from notes & plans' },
  { key: 'skills', label: 'Skills', desc: 'Skill map & usage' },
  { key: 'cost', label: 'Cost estimates', desc: 'Approx spend from token counts' },
];
const THEMES = ['dark', 'light', 'auto'];
const MOTIONS = ['full', 'reduced', 'off'];

function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}

export default function Settings({ config, onSaveConfig, themeMode, onThemeMode }) {
  const [agents, setAgents] = useState([]);
  useEffect(() => {
    fetchAgents().then(setAgents).catch(() => {});
  }, []);

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Customize</div>
        <h1>Settings</h1>
        <p>Connect your agents, shape every screen, and make BadBoard yours. Read-only over agent data — always.</p>
      </div>
    </div>
  );

  if (!config) return <>{head}<p className="mut">Loading your settings…</p></>;

  const features = config?.features || {};
  const accent = config?.accent || ACCENTS[0];
  const motion = config?.motion || 'full';

  return (
    <>
      {head}
      <div className="setwrap">
        <div className="setsec">
          <div className="h"><b>Agents</b><span className="eyebrow">plug &amp; play</span></div>
          <div className="conn">
            <div className="ci" style={{ background: 'color-mix(in srgb,var(--claude) 20%,transparent)', color: 'var(--claude)' }}>C</div>
            <div className="lbl"><b>Claude</b><p>~/.claude · ~/.claude.json</p></div>
            <span className="btn on">✓ Connected</span>
          </div>
          <div className="conn">
            <div className="ci" style={{ background: 'color-mix(in srgb,var(--codex) 20%,transparent)', color: 'var(--codex)' }}>Cx</div>
            <div className="lbl"><b>OpenAI Codex</b><p>~/.codex/sessions</p></div>
            <span className={`btn ${agents.find((a) => a.id === 'codex')?.connected ? 'on' : 'ghost'}`}>
              {agents.find((a) => a.id === 'codex')?.connected ? '✓ Connected' : 'Not connected'}
            </span>
          </div>
          <div className="conn">
            <div className="ci" style={{ background: 'color-mix(in srgb,var(--gemini) 20%,transparent)', color: 'var(--gemini)' }}>G</div>
            <div className="lbl"><b>Gemini</b><p>~/.gemini/antigravity/conversations</p></div>
            <span className={`btn ${agents.find((a) => a.id === 'gemini')?.connected ? 'on' : 'ghost'}`}>
              {agents.find((a) => a.id === 'gemini')?.connected ? '✓ Connected' : 'Not connected'}
            </span>
          </div>
        </div>

        <div className="setsec">
          <div className="h"><b>Screens</b><span className="eyebrow">show / hide</span></div>
          {SCREEN_TOGGLES.map((t) => (
            <div className="setrow" key={t.key}>
              <div className="lbl"><b>{t.label}</b><p>{t.desc}</p></div>
              <button
                className={`tog${features[t.key] !== false ? ' on' : ''}`}
                role="switch"
                aria-checked={features[t.key] !== false}
                aria-label={t.label}
                onClick={() => onSaveConfig({ features: { [t.key]: features[t.key] === false } })}
              />
            </div>
          ))}
        </div>

        <div className="setsec">
          <div className="h"><b>Appearance</b></div>
          <div className="setrow">
            <div className="lbl"><b>Theme</b><p>Dark observatory or light</p></div>
            <div className="seg">
              {THEMES.map((m) => (
                <button key={m} className={themeMode === m ? 'on' : ''} onClick={() => onThemeMode(m)}>{cap(m)}</button>
              ))}
            </div>
          </div>
          <div className="setrow">
            <div className="lbl"><b>Accent</b><p>The one highlight colour</p></div>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  className={`sw${accent === a ? ' on' : ''}`}
                  style={{ background: a }}
                  aria-label={`Accent ${a}`}
                  onClick={() => onSaveConfig({ accent: a })}
                />
              ))}
            </div>
          </div>
          <div className="setrow">
            <div className="lbl"><b>Motion</b><p>Animation intensity</p></div>
            <div className="seg">
              {MOTIONS.map((m) => (
                <button key={m} className={motion === m ? 'on' : ''} onClick={() => onSaveConfig({ motion: m })}>{cap(m)}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="hint">◇ BadBoard only ever reads your agent logs — it never writes to them. Your overrides live in ~/.claude-dashboard/</div>
    </>
  );
}
