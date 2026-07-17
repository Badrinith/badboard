# Atlas Phase A — Design System + Shell + Board Restyle

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the v1 four-screen UI with the approved **Atlas** shell — design tokens, nav rail, top bar (agent switcher, 5-hour gauge, ⌘K hint, theme toggle), keyboard-routed five-screen layout — and move the existing Board into the new design, backed by the `/api/board` we already ship.

**Architecture:** A single token stylesheet (`atlas.css`) ported verbatim from the approved prototype drives all styling via CSS custom properties. Small presentational shell components (`NavRail`, `AgentSwitcher`, `TopBar`) compose in `App.jsx`, which owns screen routing and theme. The four v1 screens are deleted; Overview/Projects/Skills/Settings land as stubs to be built in Phases B–E.

**Tech Stack:** React 19 (Vite), plain CSS custom properties, Framer Motion (via existing `src/motion/` primitives), Vitest + @testing-library/react.

## Global Constraints

- Plain JavaScript/JSX only — no TypeScript.
- **`docs/design/atlas-prototype.html` is the canonical visual reference.** Copy tokens, class names, and markup structure from it verbatim. Do not invent new colours, spacing, or class names.
- Style **only through tokens** (`var(--amber)` etc.). Never hardcode a hex in a component.
- Amber (`--amber`) is reserved for live/active/you. Teal (`--teal`) is the data colour. Semantic good/warn/crit are separate and are not the accent.
- All numerals, labels, and paths use `--mono` with `font-variant-numeric: tabular-nums`.
- Both themes must work: default dark; `prefers-color-scheme` honoured; explicit `data-theme="dark"|"light"` on `<html>` overrides in both directions.
- Honour `prefers-reduced-motion` **and** the app's motion setting — reuse `frontend/src/motion/` primitives; do not reimplement motion gating inline.
- Keyboard: `1`–`5` switch screens (ignored while typing in an input/textarea).
- Backend is unchanged in this phase. `/api/board` and `/api/config` already exist and must not be modified.
- Frontend tests run from `frontend/` with `npx vitest run`. The full suite must stay green.

---

### Task 1: Atlas stylesheet (tokens + base + shell CSS)

**Files:**
- Create: `frontend/src/styles/atlas.css`
- Modify: `frontend/src/main.jsx` — import the stylesheet

**Interfaces:**
- Produces: the token layer and shell classes every later task styles against — `:root` custom properties, `.app`, `.amb`, `.rail`, `.brand`, `.logo`, `.nav`, `.prof`, `.main`, `.topbar`, `.agents`, `.agent`, `.cmdk`, `.tbtn`, `.gauge`, `.canvas`, `.screen`, `.scrhead`, `.pillrow`, `.pill`, `.mono`, `.eyebrow`, `.num`, plus the board classes `.board`, `.col`, `.colh`, `.kc`. Tasks 3–7 use these exact names.

**Note on testing:** CSS is not unit-tested (jsdom does not apply stylesheets). It is verified by a passing production build in Step 3 and visually in Task 8. Do not write an assertion-free test to satisfy TDD here.

- [ ] **Step 1: Read the reference and copy the styles**

Open `docs/design/atlas-prototype.html`. Copy into a new `frontend/src/styles/atlas.css`, **verbatim and in this order**, everything from its `<style>` block EXCEPT the prototype-only screen sections:

Copy these blocks:
- the entire `:root{...}` token block
- `:root[data-theme="light"]{...}`
- the `@media (prefers-color-scheme:light){...}` block
- the base rules: `*`, `html,body`, `body`, `.mono`, `.eyebrow`, `.num`, `button`, `:focus-visible`, the `::-webkit-scrollbar*` rules
- `/* APP SHELL */` through the end of the `.gauge` rules (i.e. `.app`, `.amb`, `.rail`, `.brand`, `.logo`, `.nav`, `.prof`, `.main`, `.topbar`, `.agents`, `.agent`, `@keyframes live`, `.cmdk`, `.tbtn`, `.gauge`)
- the canvas rules: `.canvas`, `.screen`, `.screen.active`, `@keyframes enter`, the `@media (prefers-reduced-motion:reduce)` rule, `.scrhead`, `.pillrow`, `.pill`
- the `/* BOARD */` block: `.board`, `.col`, `.colh`, `.col::before`, `.col.k1`–`.col.k4`, `.kc`, `.kc:hover`, `.kc .t`, `.kc .m`, `.kc .due`

Do NOT copy: `.bento`/`.tile`/`.ach`/`.badge` (Phase B), `.pgrid`/`.pcard`/`.shot`/`.fx-*` (Phase C), `.skwrap`/`.skmap`/`.sklist`/`.skrow` (Phase D), `.setwrap`/`.setsec`/`.setrow`/`.tog`/`.conn`/`.seg`/`.sw` (Phase E), `.hint`.

- [ ] **Step 2: Import it in `frontend/src/main.jsx`**

Add this import directly above the existing `import App from './App.jsx'` line:

```jsx
import './styles/atlas.css'
```

- [ ] **Step 3: Verify the build compiles the CSS**

Run: `cd frontend && npx vite build`
Expected: build succeeds, no CSS syntax errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/styles/atlas.css frontend/src/main.jsx
git commit -m "feat: add Atlas design tokens and shell stylesheet"
```

---

### Task 2: Theme hook

**Files:**
- Create: `frontend/src/theme/useTheme.js`
- Test: `frontend/src/theme/useTheme.test.jsx`

**Interfaces:**
- Produces: `applyTheme(mode)` — sets `data-theme` on `<html>` for `'dark'|'light'`, removes it for `'auto'`. `useTheme(initial='dark')` — returns `{ mode, setMode, toggle }`; persists to `localStorage` key `atlas.theme`; applies on mount and on change. Task 5 (TopBar) and Task 6 (App) consume it.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/theme/useTheme.test.jsx
import { render, screen, act } from '@testing-library/react';
import { test, expect, beforeEach } from 'vitest';
import { useTheme } from './useTheme';

function Probe() {
  const { mode, toggle, setMode } = useTheme('dark');
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <button onClick={toggle}>toggle</button>
      <button onClick={() => setMode('auto')}>auto</button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('applies dark on mount, toggles to light, and auto clears the attribute', () => {
  render(<Probe />);
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(screen.getByTestId('mode').textContent).toBe('dark');

  act(() => screen.getByText('toggle').click());
  expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  expect(localStorage.getItem('atlas.theme')).toBe('light');

  act(() => screen.getByText('auto').click());
  expect(document.documentElement.getAttribute('data-theme')).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/theme/useTheme.test.jsx`
Expected: FAIL — `Cannot find module './useTheme'`

- [ ] **Step 3: Write `frontend/src/theme/useTheme.js`**

```js
import { useEffect, useState } from 'react';

const KEY = 'atlas.theme';

export function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function useTheme(initial = 'dark') {
  const [mode, setMode] = useState(() => {
    try {
      return localStorage.getItem(KEY) || initial;
    } catch (e) {
      return initial;
    }
  });

  useEffect(() => {
    applyTheme(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch (e) {
      /* storage unavailable — theme still applied */
    }
  }, [mode]);

  return { mode, setMode, toggle: () => setMode((m) => (m === 'dark' ? 'light' : 'dark')) };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/theme/useTheme.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/theme/
git commit -m "feat: add theme hook with dark/light/auto and persistence"
```

---

### Task 3: NavRail

**Files:**
- Create: `frontend/src/shell/NavRail.jsx`
- Test: `frontend/src/shell/NavRail.test.jsx`

**Interfaces:**
- Produces: named export `SCREENS = [{id,label}]` in order `overview, projects, board, skills, settings`; default export `NavRail({ active, onNavigate, enabled })`. `enabled` is an optional map like `{board:false}`; a screen whose id maps to `false` is not rendered. Task 6 consumes both.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/shell/NavRail.test.jsx
import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import NavRail, { SCREENS } from './NavRail';

// NOTE: each nav button's textContent is "Overview1" (label + keyboard hint),
// so an exact getByText('Overview') will NOT match it. Query by role + regex.
test('renders all five screens in order and marks the active one', () => {
  render(<NavRail active="board" onNavigate={() => {}} />);
  expect(SCREENS.map((s) => s.id)).toEqual(['overview', 'projects', 'board', 'skills', 'settings']);
  ['Overview', 'Projects', 'Board', 'Skills', 'Settings'].forEach((l) =>
    expect(screen.getByRole('button', { name: new RegExp(l) })).toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: /Board/ })).toHaveClass('on');
});

test('hides a screen disabled by a feature toggle', () => {
  render(<NavRail active="overview" onNavigate={() => {}} enabled={{ board: false }} />);
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Overview/ })).toBeInTheDocument();
});

test('calls onNavigate with the screen id', () => {
  const onNavigate = vi.fn();
  render(<NavRail active="overview" onNavigate={onNavigate} />);
  screen.getByRole('button', { name: /Skills/ }).click();
  expect(onNavigate).toHaveBeenCalledWith('skills');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/shell/NavRail.test.jsx`
Expected: FAIL — `Cannot find module './NavRail'`

- [ ] **Step 3: Write `frontend/src/shell/NavRail.jsx`**

Icons are copied from the prototype's nav `<svg>` markup.

```jsx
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
        <div className="logo" />
        <div>
          <b>Atlas</b>
          <div className="tag">your build, mapped</div>
        </div>
      </div>
      <nav className="nav">
        {visible.map((s, i) => (
          <button
            key={s.id}
            className={active === s.id ? 'on' : ''}
            onClick={() => onNavigate(s.id)}
          >
            {ICONS[s.id]}
            {s.label}
            <span className="kb">{i + 1}</span>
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/shell/NavRail.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/shell/NavRail.jsx frontend/src/shell/NavRail.test.jsx
git commit -m "feat: add Atlas nav rail with feature-toggle aware screens"
```

---

### Task 4: AgentSwitcher

**Files:**
- Create: `frontend/src/shell/AgentSwitcher.jsx`
- Test: `frontend/src/shell/AgentSwitcher.test.jsx`

**Interfaces:**
- Produces: named export `AGENTS = [{id,label}]` for `claude, codex, gemini`; default export `AgentSwitcher({ active, onSelect })`. Each button gets class `agent c-<id>` plus `on` when active. Task 5 consumes both.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/shell/AgentSwitcher.test.jsx
import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import AgentSwitcher, { AGENTS } from './AgentSwitcher';

test('renders every agent and marks the active one', () => {
  render(<AgentSwitcher active="claude" onSelect={() => {}} />);
  expect(AGENTS.map((a) => a.id)).toEqual(['claude', 'codex', 'gemini']);
  expect(screen.getByRole('button', { name: /Claude/ })).toHaveClass('on');
  expect(screen.getByRole('button', { name: /Codex/ })).not.toHaveClass('on');
});

test('calls onSelect with the agent id', () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  screen.getByRole('button', { name: /Gemini/ }).click();
  expect(onSelect).toHaveBeenCalledWith('gemini');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/shell/AgentSwitcher.test.jsx`
Expected: FAIL — `Cannot find module './AgentSwitcher'`

- [ ] **Step 3: Write `frontend/src/shell/AgentSwitcher.jsx`**

```jsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/shell/AgentSwitcher.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/shell/AgentSwitcher.jsx frontend/src/shell/AgentSwitcher.test.jsx
git commit -m "feat: add agent switcher for plug-and-play agent selection"
```

---

### Task 5: TopBar

**Files:**
- Create: `frontend/src/shell/TopBar.jsx`
- Test: `frontend/src/shell/TopBar.test.jsx`

**Interfaces:**
- Consumes: `AgentSwitcher` (Task 4).
- Produces: default export `TopBar({ agent, onAgent, windowPct, onToggleTheme })`. Renders the agent switcher, the 5-hour gauge (arc uses inline `--p` custom property = `windowPct`), the ⌘K hint, and a theme button with `aria-label="Toggle theme"`. Task 6 consumes it.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/shell/TopBar.test.jsx
import { render, screen } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import TopBar from './TopBar';

test('renders the agent switcher, gauge percent and command hint', () => {
  render(<TopBar agent="claude" onAgent={() => {}} windowPct={62} onToggleTheme={() => {}} />);
  expect(screen.getByRole('button', { name: /Claude/ })).toBeInTheDocument();
  expect(screen.getByText('62%')).toBeInTheDocument();
  expect(screen.getByText('⌘K')).toBeInTheDocument();
});

test('theme button calls onToggleTheme', () => {
  const onToggleTheme = vi.fn();
  render(<TopBar agent="claude" onAgent={() => {}} windowPct={10} onToggleTheme={onToggleTheme} />);
  screen.getByLabelText('Toggle theme').click();
  expect(onToggleTheme).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/shell/TopBar.test.jsx`
Expected: FAIL — `Cannot find module './TopBar'`

- [ ] **Step 3: Write `frontend/src/shell/TopBar.jsx`**

```jsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/shell/TopBar.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/shell/TopBar.jsx frontend/src/shell/TopBar.test.jsx
git commit -m "feat: add Atlas top bar with agent switcher, gauge and theme toggle"
```

---

### Task 6: App shell, routing, and removal of the v1 screens

**Files:**
- Modify: `frontend/src/App.jsx` — replace entirely
- Modify: `frontend/src/App.test.jsx` — replace entirely
- Create: `frontend/src/screens/Overview.jsx`
- Create: `frontend/src/screens/Projects.jsx`
- Create: `frontend/src/screens/Skills.jsx`
- Create: `frontend/src/screens/Settings.jsx`
- Delete: `frontend/src/screens/Home.jsx`, `Home.test.jsx`, `Wrapped.jsx`, `Wrapped.test.jsx`, `Character.jsx`, `Character.test.jsx`, `Collection.jsx`, `Collection.test.jsx`

**Interfaces:**
- Consumes: `NavRail`+`SCREENS` (Task 3), `TopBar` (Task 5), `useTheme` (Task 2), `MotionProvider` (existing `src/motion/MotionProvider`), `Board` (existing, restyled in Task 7).
- Produces: default export `App` rendering the shell and routing between the five screens; keyboard `1`–`5` switches screens unless focus is in an INPUT/TEXTAREA. Stub screens each render their title so the shell is navigable before Phases B–E.

- [ ] **Step 1: Write the four stub screens**

```jsx
// frontend/src/screens/Overview.jsx
export default function Overview() {
  return (
    <>
      <div className="scrhead"><div><div className="eyebrow">Mission control</div><h1>Overview</h1><p>Usage, momentum and achievements — built in Phase B.</p></div></div>
    </>
  );
}
```

```jsx
// frontend/src/screens/Projects.jsx
export default function Projects() {
  return (
    <>
      <div className="scrhead"><div><div className="eyebrow">Portfolio</div><h1>Projects</h1><p>Everything you're building — built in Phase C.</p></div></div>
    </>
  );
}
```

```jsx
// frontend/src/screens/Skills.jsx
export default function Skills() {
  return (
    <>
      <div className="scrhead"><div><div className="eyebrow">Capabilities</div><h1>Skills</h1><p>Skill map and usage — built in Phase D.</p></div></div>
    </>
  );
}
```

```jsx
// frontend/src/screens/Settings.jsx
export default function Settings() {
  return (
    <>
      <div className="scrhead"><div><div className="eyebrow">Customize</div><h1>Settings</h1><p>Agents, screens and appearance — built in Phase E.</p></div></div>
    </>
  );
}
```

- [ ] **Step 2: Delete the four v1 screens and their tests**

```bash
cd ~/ClaudeDashboard
git rm frontend/src/screens/Home.jsx frontend/src/screens/Home.test.jsx \
       frontend/src/screens/Wrapped.jsx frontend/src/screens/Wrapped.test.jsx \
       frontend/src/screens/Character.jsx frontend/src/screens/Character.test.jsx \
       frontend/src/screens/Collection.jsx frontend/src/screens/Collection.test.jsx
```

- [ ] **Step 3: Write the failing test — replace `frontend/src/App.test.jsx` entirely**

```jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import App from './App';

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          enabled: true,
          counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
          columns: { backlog: [], next: [], inprogress: [], done: [] },
        }),
    })
  );
});

// NOTE: nav buttons read as "Overview1" etc (label + keyboard hint), and the
// active screen also renders an <h1> with the same word — query nav by role.
test('renders the Atlas shell with all five nav entries and the agent switcher', () => {
  render(<App />);
  ['Overview', 'Projects', 'Board', 'Skills', 'Settings'].forEach((l) =>
    expect(screen.getByRole('button', { name: new RegExp(l) })).toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: /Claude/ })).toBeInTheDocument();
});

test('starts on Overview and navigates to Skills on click', async () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  screen.getByRole('button', { name: /Skills/ }).click();
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument());
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/App.test.jsx`
Expected: FAIL — the old App renders Home/Wrapped/Character/Collection, not the Atlas shell.

- [ ] **Step 5: Write `frontend/src/App.jsx` — replace the file entirely**

```jsx
import { useEffect, useState } from 'react';
import './index.css';
import NavRail, { SCREENS } from './shell/NavRail';
import TopBar from './shell/TopBar';
import { MotionProvider } from './motion/MotionProvider';
import { useTheme } from './theme/useTheme';
import Overview from './screens/Overview';
import Projects from './screens/Projects';
import Board from './screens/Board';
import Skills from './screens/Skills';
import Settings from './screens/Settings';

const VIEWS = { overview: Overview, projects: Projects, board: Board, skills: Skills, settings: Settings };

export default function App() {
  const [active, setActive] = useState('overview');
  const [agent, setAgent] = useState('claude');
  const { toggle } = useTheme('dark');

  useEffect(() => {
    function onKey(e) {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const idx = Number(e.key);
      if (idx >= 1 && idx <= SCREENS.length) setActive(SCREENS[idx - 1].id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const View = VIEWS[active];

  return (
    <MotionProvider>
      <div className="amb" />
      <div className="app">
        <NavRail active={active} onNavigate={setActive} />
        <div className="main">
          <TopBar agent={agent} onAgent={setAgent} windowPct={62} onToggleTheme={toggle} />
          <div className="canvas">
            <section className="screen active" key={active}>
              <View />
            </section>
          </div>
        </div>
      </div>
    </MotionProvider>
  );
}
```

- [ ] **Step 6: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS — App, NavRail, AgentSwitcher, TopBar, useTheme, motion primitives, and Board suites all green. The four deleted v1 suites are gone.

- [ ] **Step 7: Commit**

```bash
git add -A frontend/src
git commit -m "feat: Atlas shell with five-screen routing; remove v1 screens"
```

---

### Task 7: Restyle Board into the Atlas design

**Files:**
- Modify: `frontend/src/screens/Board.jsx`
- Modify: `frontend/src/screens/Board.test.jsx` — add a screen-header assertion

**Interfaces:**
- Consumes: `fetchBoard`, `saveBoardOverride` from `../api` (unchanged); `useMotionLevel` from `../motion/MotionProvider` (unchanged behaviour).
- Produces: the Board screen using Atlas classes (`.scrhead`, `.pillrow`/`.pill`, `.board`, `.col k1..k4`, `.colh`, `.kc`) instead of Tailwind utilities. All existing behaviour — loading state, `enabled:false` message, drag/drop persisting via `saveBoardOverride`, motion-level gating, `dataTransfer.setData`, drop error handling — must be preserved exactly.

- [ ] **Step 1: Add the header assertion to `frontend/src/screens/Board.test.jsx`**

Add this test to the existing file (keep every existing test unchanged):

```jsx
test('renders the Atlas screen header', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: true,
        counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
        columns: { backlog: [], next: [], inprogress: [], done: [] },
      }),
    })
  );
  render(<MotionProvider initialLevel="off"><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument());
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Board.test.jsx`
Expected: FAIL — Board has no `<h1>Board</h1>` header yet.

- [ ] **Step 3: Rewrite `frontend/src/screens/Board.jsx`**

Read the current file first and preserve its logic verbatim; only the returned markup/classes change.

```jsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchBoard, saveBoardOverride } from '../api';
import { useMotionLevel } from '../motion/MotionProvider';

const COLUMNS = [
  { key: 'backlog', label: 'Ideas', k: 'k1' },
  { key: 'next', label: 'Prep', k: 'k2' },
  { key: 'inprogress', label: 'Building', k: 'k3' },
  { key: 'done', label: 'Shipped', k: 'k4' },
];

export default function Board() {
  const [board, setBoard] = useState(null);
  const [dragId, setDragId] = useState(null);
  const { level } = useMotionLevel();
  const animate = level !== 'off';

  useEffect(() => {
    fetchBoard().then(setBoard).catch(() => setBoard(null));
  }, []);

  async function drop(column) {
    if (!dragId) return;
    try {
      const updated = await saveBoardOverride({ id: dragId, column });
      setBoard(updated);
    } catch (e) {
      /* keep the board as-is on failure */
    } finally {
      setDragId(null);
    }
  }

  function handleDragStart(e, card) {
    e.dataTransfer.setData('text/plain', card.id);
    e.dataTransfer.effectAllowed = 'move';
    setDragId(card.id);
  }

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Flow</div>
        <h1>Board</h1>
        <p>Ideas, prep and work in flight — pulled from your notes, plans and TODOs.</p>
      </div>
    </div>
  );

  if (!board) return <>{head}<p className="mut">Loading your board…</p></>;
  if (board.enabled === false) return <>{head}<p className="mut">Board is turned off in Settings.</p></>;

  return (
    <>
      {head}
      <div className="board">
        {COLUMNS.map((col) => (
          <div
            key={col.key}
            className={`col ${col.k}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(col.key)}
          >
            <div className="colh">
              <span>{col.label}</span>
              <span className="n num">{board.counts[col.key]}</span>
            </div>
            {board.columns[col.key].map((card) =>
              animate ? (
                <motion.div
                  key={card.id}
                  layout
                  draggable
                  onDragStart={(e) => handleDragStart(e, card)}
                  whileHover={{ scale: level === 'reduced' ? 1.005 : 1.01 }}
                  className="kc"
                >
                  <div className="t">{card.title}</div>
                  <div className="m">
                    <span>{card.project}</span>
                    {card.dueDate && <span className="due">due {card.dueDate}</span>}
                    {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                  </div>
                </motion.div>
              ) : (
                <div key={card.id} draggable onDragStart={(e) => handleDragStart(e, card)} className="kc">
                  <div className="t">{card.title}</div>
                  <div className="m">
                    <span>{card.project}</span>
                    {card.dueDate && <span className="due">due {card.dueDate}</span>}
                    {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                  </div>
                </div>
              )
            )}
          </div>
        ))}
      </div>
    </>
  );
}
```

- [ ] **Step 4: Update the column-label expectations in the existing tests**

The existing Board tests assert the old labels `Next Up` / `Backlog`. The Atlas design renames the columns to **Ideas / Prep / Building / Shipped** (same underlying `backlog|next|inprogress|done` keys). Update those assertions in `frontend/src/screens/Board.test.jsx` to the new labels — e.g. a test that expected `'Next Up'` now expects `'Prep'`, and `'Backlog'` now expects `'Ideas'`. Do not change any other assertion.

- [ ] **Step 5: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS (all suites)

- [ ] **Step 6: Commit**

```bash
git add frontend/src/screens/Board.jsx frontend/src/screens/Board.test.jsx
git commit -m "feat: restyle Board into the Atlas design system"
```

---

### Task 8: Full-stack verification

**Files:**
- No new files — verifies Tasks 1–7 against the real backend.

- [ ] **Step 1: Run both suites**

Run: `cd ~/ClaudeDashboard && npx jest` then `cd frontend && npx vitest run`
Expected: PASS both (backend unchanged at 55 tests; frontend all green)

- [ ] **Step 2: Build the frontend**

Run: `cd frontend && npx vite build`
Expected: build succeeds.

- [ ] **Step 3: Start the dev servers**

Run: `cd ~/ClaudeDashboard && npm run dev`
Expected: backend on 4173, Vite prints its local URL.

- [ ] **Step 4: Verify the shell in the browser**

Open the Vite URL. Confirm:
- The Atlas shell renders: nav rail (Atlas brand, five screens), top bar (agent switcher with Claude active/amber, 5h gauge, ⌘K hint, theme toggle).
- Pressing `1`–`5` switches screens; clicking nav items does too; the active item shows the amber edge marker.
- **Board** shows real cards from `/api/board` in Atlas styling with four columns (Ideas / Prep / Building / Shipped), severity/due chips.
- The theme toggle flips dark ↔ light and both are legible.
- No console errors.

If any of the above fails, treat it as a bug against the relevant task — do not patch around it here.

- [ ] **Step 5: Commit the verified state**

```bash
git commit --allow-empty -m "chore: verify Atlas shell and Board against real data"
```
