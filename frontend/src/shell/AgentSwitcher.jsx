import { useEffect, useState } from 'react';
import { fetchAgents } from '../api';

const DEFAULT_AGENTS = [
  { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
  { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: false },
  { id: 'gemini', label: 'Gemini', tint: '#8B93FF', connected: false },
];

export default function AgentSwitcher({ active, onSelect }) {
  const [agents, setAgents] = useState(DEFAULT_AGENTS);

  useEffect(() => {
    fetchAgents().then(setAgents).catch(() => { /* keep defaults */ });
  }, []);

  return (
    <div className="agents">
      {agents.map((a) => (
        <button
          key={a.id}
          className={`agent c-${a.id}${active === a.id ? ' on' : ''}${!a.connected ? ' soon' : ''}`}
          onClick={() => a.connected && onSelect(a.id)}
          aria-disabled={!a.connected}
          title={a.connected ? a.label : `${a.label} — not connected`}
        >
          <span className="d" />
          {a.label}
        </button>
      ))}
    </div>
  );
}
