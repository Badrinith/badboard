export const AGENTS = [
  { id: 'claude', label: 'Claude' },
  { id: 'codex', label: 'Codex' },
  { id: 'gemini', label: 'Gemini' },
];

export default function AgentSwitcher({ active, onSelect }) {
  return (
    <div className="agents">
      {AGENTS.map((a) => (
        <button
          key={a.id}
          className={`agent c-${a.id}${active === a.id ? ' on' : ''}`}
          onClick={() => onSelect(a.id)}
        >
          <span className="d" />
          {a.label}
        </button>
      ))}
    </div>
  );
}
