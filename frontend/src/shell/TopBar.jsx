import AgentSwitcher from './AgentSwitcher';

export default function TopBar({ agent, onAgent, windowPct, onToggleTheme }) {
  return (
    <div className="topbar">
      <AgentSwitcher active={agent} onSelect={onAgent} />
      <div className="gauge" title="5-hour usage window">
        <span className="arc" style={{ '--p': windowPct }} />
        <small>
          5h window
          <br />
          <b className="num">{windowPct}%</b>
        </small>
      </div>
      <div className="cmdk">
        Search or run a command…<span className="k">⌘K</span>
      </div>
      <button className="tbtn" aria-label="Toggle theme" onClick={onToggleTheme}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </button>
    </div>
  );
}
