export const SCREENS = [
  { id: 'overview', label: 'Overview' },
  { id: 'projects', label: 'Projects' },
  { id: 'board', label: 'Board' },
  { id: 'skills', label: 'Skills' },
  { id: 'settings', label: 'Settings' },
];

const ICONS = {
  overview: (
    <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
  ),
  projects: <svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /></svg>,
  board: (
    <svg viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1" /><rect x="10" y="4" width="5" height="10" rx="1" /><rect x="17" y="4" width="4" height="14" rx="1" /></svg>
  ),
  skills: (
    <svg viewBox="0 0 24 24"><circle cx="6" cy="7" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="12" cy="17" r="2.5" /><path d="M8 8l8-1M8 8l3 7M16 7l-4 8" /></svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></svg>
  ),
};

export default function NavRail({ active, onNavigate, enabled }) {
  const visible = SCREENS.filter((s) => !enabled || enabled[s.id] !== false);

  return (
    <aside className="rail">
      <div className="brand">
        <div className="logo">
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
            <rect className="bb-bar bb-b1" x="1.5" y="4" width="4.5" height="14" rx="1.5" fill="var(--amber)" />
            <rect className="bb-bar bb-b2" x="7.75" y="1.5" width="4.5" height="16.5" rx="1.5" fill="var(--teal)" />
            <rect className="bb-bar bb-b3" x="14" y="6" width="4.5" height="12" rx="1.5" fill="var(--violet)" />
          </svg>
        </div>
        <div>
          <b>BadBoard</b>
          <div className="tag">Your AI dashboard</div>
        </div>
      </div>
      <nav className="nav">
        {visible.map((s) => (
          <button
            key={s.id}
            className={active === s.id ? 'on' : ''}
            onClick={() => onNavigate(s.id)}
          >
            {ICONS[s.id]}
            {s.label}
            <span className="kb">{SCREENS.findIndex((x) => x.id === s.id) + 1}</span>
          </button>
        ))}
      </nav>
      <div className="spring" />
      <div className="prof">
        <div className="av">B</div>
        <div>
          <b style={{ fontSize: '12.5px' }}>You</b>
          <small>local · read-only</small>
        </div>
      </div>
    </aside>
  );
}
