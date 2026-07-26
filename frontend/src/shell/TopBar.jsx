import AgentSwitcher from './AgentSwitcher';

// Compact readout of real OpenAI account spend, shown only for Codex.
function OpenAISpend({ usage }) {
  if (!usage) return null;
  if (usage.connected) {
    return (
      <div className="spend" title={`Live from OpenAI ${usage.source}`}>
        <small>
          {usage.label}
          <br />
          <b className="num">{`$${usage.spendUsd.toFixed(2)}`}</b>
        </small>
      </div>
    );
  }
  const hint = usage.reason === 'unauthorized'
    ? 'Needs an OpenAI Admin key'
    : usage.reason === 'no-key'
      ? 'Set OPENAI_ADMIN_KEY to connect'
      : 'OpenAI usage unavailable';
  return (
    <div className="spend spend--empty" title={hint}>
      <small>
        OpenAI
        <br />
        <b className="num">connect</b>
      </small>
    </div>
  );
}

export default function TopBar({ agent, onAgent, usage, openaiUsage, onToggleTheme }) {
  const hasUsage = usage && typeof usage.percent === 'number';
  const pct = hasUsage ? usage.percent : 0;
  const label = hasUsage ? usage.label : 'no usage data';
  const title = hasUsage && usage.resetsAt
    ? `Usage window resets ${new Date(usage.resetsAt * 1000).toLocaleString()}`
    : 'Live provider usage window';
  return (
    <div className="topbar">
      <AgentSwitcher active={agent} onSelect={onAgent} />
      <div className={`gauge${hasUsage ? '' : ' gauge--empty'}`} title={title}>
        <span className="arc" style={{ '--p': pct }} />
        <small>
          {label}
          <br />
          <b className="num">{hasUsage ? `${pct}%` : '—'}</b>
        </small>
      </div>
      {agent === 'codex' && <OpenAISpend usage={openaiUsage} />}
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
