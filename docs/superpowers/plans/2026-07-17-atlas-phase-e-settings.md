# Atlas Phase E: Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Settings stub with the real customization screen — agent connection rows, per-screen show/hide toggles, theme/accent/motion appearance controls — all wired to the already-working `GET/POST /api/config`, and make those toggles actually take effect across the app (hidden screens disappear from the nav, cost estimates disappear when turned off, motion level and accent apply globally).

**Architecture:** `/api/config` already exists and deep-merges patches (`server/routes/config.js` + `server/state/config.js`) — this phase adds one config key (`accent`), makes two existing keys take real effect (`cost` nulls out cost fields in `/api/overview` and `/api/projects`; screen feature keys drive `NavRail`'s already-built-but-unused `enabled` prop), and builds the Settings UI. App-level wiring lifts config into `App`, which passes `config`/`onSaveConfig`/`themeMode`/`onThemeMode` to every screen (screens other than Settings ignore them). The long-flagged NavRail keyboard-hint desync is resolved here with **stable per-screen hints**: every screen keeps its number from the unfiltered `SCREENS` list, and the `1`–`5` handler skips disabled screens — hint and shortcut can never disagree.

**Tech Stack:** Express 5 (CommonJS), React 19 (plain JSX), Vitest + Testing Library (frontend), Jest + Supertest (backend). No new dependencies.

## Global Constraints

- Local-only: no network calls, no database, no new npm dependencies. `~/.claude` read-only; `~/.claude-dashboard/` (via `readState`/`writeState`) is the only writable path — Settings writes exclusively through the existing `POST /api/config`.
- Plain JSX, CommonJS on the backend — no TypeScript.
- CSS comes verbatim from `docs/design/atlas-prototype.html`'s `/* ============ SETTINGS ============ */` block (lines 203–227). Deviations must be documented inline in the task.
- Accent swatch hexes come verbatim from the prototype (line 414): `#F5B33F #37C9C0 #8B93FF #4ADE80 #F4547E`. The accent mechanism is the prototype's own: set `--amber` inline on `document.documentElement` (remove the inline property when the accent is the default `#F5B33F`, so the light theme's own `--amber` override keeps working).
- No fabricated state: Codex/Gemini rows must NOT show a clickable "Connect" button that does nothing — they show a plain "Ships in Phase F" tag. The footer hint names the real state dir `~/.claude-dashboard/`, not the prototype's `~/.atlas/`.
- Settings can never be hidden — it has no feature toggle (it is the way back). Overview's screen toggle maps to the pre-existing feature key `insights`, NOT a new `overview` key.
- TDD: write the failing test, watch it fail, implement, watch it pass, commit — every task.
- Verify live in the browser against the real running app before the phase is called done.

---

### Task 1: Backend — `accent` config key + cost-toggle takes effect in routes

**Files:**
- Modify: `server/state/config.js` (DEFAULT_CONFIG only)
- Modify: `server/routes/overview.js`
- Modify: `server/routes/projects.js`
- Modify (tests): `server/state/config.test.js`, `server/routes/overview.test.js`, `server/routes/projects.test.js`

**Interfaces:**
- Produces: `DEFAULT_CONFIG.accent === '#F5B33F'` (merges/persists via existing `loadConfig`/`saveConfig`, no code change needed there).
- Produces: `/api/overview` returns `cost: null` (instead of `{usd, estimate}`) when the `cost` feature is off; `/api/projects` returns `cost: null` per project when off. All other fields unchanged.

- [ ] **Step 1: Write the failing tests**

In `server/state/config.test.js`, extend the defaults test (currently lines 12–17):

```js
test('loadConfig returns defaults with all features on', () => {
  const { loadConfig } = require('./config');
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(true);
  expect(cfg.features.skills).toBe(true);
  expect(cfg.accent).toBe('#F5B33F');
  expect(cfg.motion).toBe('full');
});
```

In `server/routes/overview.test.js`, append (the file already has the disabled-insights pattern at its end — same shape):

```js
test('GET /api/overview nulls cost when the cost feature is off', async () => {
  await request(app).post('/api/config').send({ features: { cost: false } });
  try {
    const res = await request(app).get('/api/overview');
    expect(res.body.enabled).toBe(true);
    expect(res.body.cost).toBeNull();
  } finally {
    await request(app).post('/api/config').send({ features: { cost: true } });
  }
});
```

In `server/routes/projects.test.js`, append:

```js
test('GET /api/projects nulls per-project cost when the cost feature is off', async () => {
  await request(app).post('/api/config').send({ features: { cost: false } });
  try {
    const res = await request(app).get('/api/projects');
    const p = res.body.projects.find((x) => x.root === repo);
    expect(p.cost).toBeNull();
  } finally {
    await request(app).post('/api/config').send({ features: { cost: true } });
  }
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest server/state/config.test.js server/routes/overview.test.js server/routes/projects.test.js`
Expected: 3 failures — `cfg.accent` undefined; overview `cost` is an object, not null; projects `cost` is a number, not null.

- [ ] **Step 3: Implement**

`server/state/config.js` — add `accent` after `theme` in `DEFAULT_CONFIG`:

```js
  motion: 'full', // 'full' | 'reduced' | 'off'
  theme: 'dark',
  accent: '#F5B33F',
  tokenTarget: 20000000,
```

`server/routes/overview.js` — the route already imports `isFeatureEnabled` (it gates on `insights` at the top). Change the `cost:` line in the response object (currently line 39):

```js
    cost: isFeatureEnabled('cost') ? { usd: costForModels(models), estimate: true } : null,
```

`server/routes/projects.js` — in `build()`, read the flag once before the `.map` (after `const now = Date.now();`):

```js
  const now = Date.now();
  const costEnabled = isFeatureEnabled('cost');
```

and change the per-project `cost:` line (currently line 77):

```js
      cost: costEnabled ? costForModels(models) : null,
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/state/config.test.js server/routes/overview.test.js server/routes/projects.test.js`
Expected: PASS (all tests in all three files).

- [ ] **Step 5: Commit**

```bash
git add server/state/config.js server/routes/overview.js server/routes/projects.js server/state/config.test.js server/routes/overview.test.js server/routes/projects.test.js
git commit -m "feat: add accent config key and make the cost toggle real in overview/projects"
```

---

### Task 2: Frontend — render gracefully when cost is null

**Files:**
- Modify: `frontend/src/screens/Overview.jsx`
- Modify: `frontend/src/screens/Projects.jsx`
- Modify (tests): `frontend/src/screens/Overview.test.jsx`, `frontend/src/screens/Projects.test.jsx`

**Interfaces:**
- Consumes: `cost: null` from Task 1's API shapes.
- Produces: Overview omits the "Est. cost" stat when `d.cost` is null; Projects omits the `· $X.XX` suffix when `p.cost` is null. No other visual change.

- [ ] **Step 1: Write the failing tests**

Append to `frontend/src/screens/Overview.test.jsx` (copy the file's existing mock-fetch + render pattern; the existing test's DATA object has `cost: { usd: 123, estimate: true }` — clone that DATA with `cost: null`):

```jsx
test('omits the cost stat when cost estimates are turned off', async () => {
  mock({ ...DATA, cost: null });
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.queryByText('Est. cost')).not.toBeInTheDocument();
});
```

(If the file's existing mock helper or DATA constant is named differently, follow the file's own naming — the assertion is what matters: `Est. cost` absent when `cost` is null, present in the existing happy-path test.)

Append to `frontend/src/screens/Projects.test.jsx`:

```jsx
test('omits the cost suffix when cost estimates are turned off', async () => {
  const noCost = { ...DATA, projects: DATA.projects.map((p) => ({ ...p, cost: null })) };
  mock(noCost);
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('KidDrop')).toBeInTheDocument());
  expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run (from `frontend/`): `npx vitest run src/screens/Overview.test.jsx src/screens/Projects.test.jsx`
Expected: FAIL — Overview crashes on `d.cost.usd` (TypeError) or shows the stat; Projects crashes on `p.cost.toFixed` (TypeError).

- [ ] **Step 3: Implement**

`frontend/src/screens/Overview.jsx` — the "Est. cost" stat currently reads (line 78):

```jsx
            <div><div className="k">Est. cost</div><b className="num" title="Estimated from token counts — not a billed amount">${d.cost.usd.toFixed(0)}</b></div>
```

Replace with:

```jsx
            {d.cost && <div><div className="k">Est. cost</div><b className="num" title="Estimated from token counts — not a billed amount">${d.cost.usd.toFixed(0)}</b></div>}
```

`frontend/src/screens/Projects.jsx` — the meta line currently reads (line 103):

```jsx
                  <span>{p.edits} edits · {fmt(p.tokens)} · ${p.cost.toFixed(2)}</span>
```

Replace with:

```jsx
                  <span>{p.edits} edits · {fmt(p.tokens)}{p.cost != null ? ` · $${p.cost.toFixed(2)}` : ''}</span>
```

- [ ] **Step 4: Run tests to verify they pass**

Run (from `frontend/`): `npx vitest run src/screens/Overview.test.jsx src/screens/Projects.test.jsx`
Expected: PASS (all tests in both files, including the pre-existing ones that assert cost IS shown when present).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Overview.jsx frontend/src/screens/Projects.jsx frontend/src/screens/Overview.test.jsx frontend/src/screens/Projects.test.jsx
git commit -m "feat: hide cost figures in Overview and Projects when the toggle is off"
```

---

### Task 3: App config wiring + stable NavRail hints + keyboard guard

**Files:**
- Modify: `frontend/src/api.js`
- Modify: `frontend/src/shell/NavRail.jsx`
- Modify: `frontend/src/App.jsx`
- Modify (tests): `frontend/src/shell/NavRail.test.jsx`, `frontend/src/App.test.jsx`

**Interfaces:**
- Consumes: `fetchConfig()` (exists in api.js), `useMotionLevel().setLevel` (exists in `frontend/src/motion/MotionProvider.jsx`), `useTheme` (exists), NavRail's `enabled` prop (exists, currently never passed).
- Produces:
  - `saveConfig(patch)` in `frontend/src/api.js` — `POST /api/config`, returns merged config JSON.
  - Every screen component is rendered as `<View config={config} onSaveConfig={handleSaveConfig} themeMode={mode} onThemeMode={setMode} />`. Task 4/5's Settings consumes these; other screens ignore them.
  - NavRail hint numbers are **stable per screen** (position in the unfiltered `SCREENS` list), regardless of filtering.
  - `1`–`5` keys skip disabled screens; if the active screen becomes disabled, App falls back to the first enabled screen.
  - Config side effects applied on load AND after every save: `setLevel(config.motion)`, accent via inline `--amber` on the root (removed when accent is the default `#F5B33F`).

- [ ] **Step 1: Write the failing tests**

Append to `frontend/src/shell/NavRail.test.jsx` (follow the file's existing render pattern):

```jsx
test('hides disabled screens but keeps stable keyboard hints', () => {
  render(<NavRail active="overview" onNavigate={() => {}} enabled={{ board: false }} />);
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
  // Skills is 4th in SCREENS; its hint must stay "4" even with Board hidden.
  expect(screen.getByRole('button', { name: /Skills/ }).textContent).toContain('4');
  expect(screen.getByRole('button', { name: /Settings/ }).textContent).toContain('5');
});
```

Replace `frontend/src/App.test.jsx`'s shared `beforeEach` mock with a URL-aware one, and add a fallback test (keep the two existing tests as-is — they must still pass):

```js
function mockFetch(configBody) {
  global.fetch = vi.fn((url) =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve(
          String(url).includes('/api/config')
            ? configBody
            : {
                enabled: true,
                counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
                columns: { backlog: [], next: [], inprogress: [], done: [] },
                skills: [],
                plugins: [],
                links: [],
              }
        ),
    })
  );
}

beforeEach(() => {
  mockFetch({ features: {}, motion: 'full', accent: '#F5B33F' });
});
```

New test at the end of the file:

```js
test('falls back to the first enabled screen when the active one is hidden', async () => {
  mockFetch({ features: { board: false }, motion: 'full', accent: '#F5B33F' });
  render(<App />);
  // starts on board, but config disables it -> lands on Overview
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.queryByRole('button', { name: /Board/ })).not.toBeInTheDocument();
});
```

Note: the existing "starts on Board and navigates to Skills" test needs `await waitFor(...)` around its initial Board-heading assertion ONLY if it flakes — with `features: {}` board stays enabled and the initial synchronous render still shows Board, so it should pass unchanged.

- [ ] **Step 2: Run tests to verify they fail**

Run (from `frontend/`): `npx vitest run src/shell/NavRail.test.jsx src/App.test.jsx`
Expected: NavRail test fails (hint shows "3" for Skills — filtered index); App fallback test fails (stays on Board because App never fetches config).

- [ ] **Step 3: Implement**

`frontend/src/api.js` — append (mirrors the existing `saveBoardOverride` pattern):

```js
export async function saveConfig(patch) {
  const res = await fetch(`${BASE}/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('config update failed');
  return res.json();
}
```

`frontend/src/shell/NavRail.jsx` — change only the hint span (currently line 46). Stable per-screen hints: the number comes from the screen's position in the unfiltered `SCREENS` list, so hiding a middle screen can never renumber the others:

```jsx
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
```

`frontend/src/App.jsx` — full replacement:

```jsx
import { useEffect, useState } from 'react';
import './index.css';
import NavRail, { SCREENS } from './shell/NavRail';
import TopBar from './shell/TopBar';
import { MotionProvider, useMotionLevel } from './motion/MotionProvider';
import { useTheme } from './theme/useTheme';
import { fetchConfig, saveConfig } from './api';
import Overview from './screens/Overview';
import Projects from './screens/Projects';
import Board from './screens/Board';
import Skills from './screens/Skills';
import Settings from './screens/Settings';

const VIEWS = { overview: Overview, projects: Projects, board: Board, skills: Skills, settings: Settings };
// Screen visibility maps onto feature keys. Overview is gated by the
// pre-existing `insights` key; Settings has no key — it can never be hidden.
const FEATURE_FOR_SCREEN = { overview: 'insights', projects: 'projects', board: 'board', skills: 'skills' };
const DEFAULT_ACCENT = '#F5B33F';

function applyAccent(accent) {
  const root = document.documentElement;
  // Only pin --amber when the user picked a non-default accent; otherwise the
  // light theme's own --amber override must keep working.
  if (!accent || accent === DEFAULT_ACCENT) root.style.removeProperty('--amber');
  else root.style.setProperty('--amber', accent);
}

function AppShell() {
  // Land on Board — it renders instantly with real data and needs no config.
  const [active, setActive] = useState('board');
  const [agent, setAgent] = useState('claude');
  const [config, setConfig] = useState(null);
  const { mode, setMode, toggle } = useTheme('dark');
  const { setLevel } = useMotionLevel();

  function applyConfig(cfg) {
    setConfig(cfg);
    if (cfg.motion) setLevel(cfg.motion);
    applyAccent(cfg.accent);
  }

  useEffect(() => { fetchConfig().then(applyConfig).catch(() => setConfig(null)); }, []);

  const features = (config && config.features) || {};
  const isEnabled = (id) => {
    const key = FEATURE_FOR_SCREEN[id];
    return !key || features[key] !== false;
  };
  const enabled = Object.fromEntries(SCREENS.map((s) => [s.id, isEnabled(s.id)]));

  // If the active screen gets hidden (via a Settings toggle or saved config),
  // fall back to the first screen that is still visible.
  useEffect(() => {
    if (!isEnabled(active)) {
      const first = SCREENS.find((s) => isEnabled(s.id));
      if (first) setActive(first.id);
    }
  }, [config, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onKey(e) {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const idx = Number(e.key);
      const target = SCREENS[idx - 1];
      if (target && isEnabled(target.id)) setActive(target.id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSaveConfig(patch) {
    try {
      applyConfig(await saveConfig(patch));
    } catch (e) {
      /* keep current config on failure */
    }
  }

  const View = VIEWS[active];

  return (
    <>
      <div className="amb" />
      <div className="app">
        <NavRail active={active} onNavigate={setActive} enabled={enabled} />
        <div className="main">
          <TopBar agent={agent} onAgent={setAgent} windowPct={62} onToggleTheme={toggle} />
          <div className="canvas">
            <section className="screen active" key={active}>
              <View config={config} onSaveConfig={handleSaveConfig} themeMode={mode} onThemeMode={setMode} />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <MotionProvider>
      <AppShell />
    </MotionProvider>
  );
}
```

Notes for the implementer:
- `AppShell` must be a separate component INSIDE `MotionProvider` because it calls `useMotionLevel()` — the provider's own component can't consume its context.
- Check `frontend/src/motion/MotionProvider.jsx` exports `useMotionLevel` (it does; `MotionProvider` and `useMotionLevel` are both named exports).
- The keyboard shortcut comment in `App.test.jsx` ("nav buttons read as Overview1") still holds — do not change those queries.

- [ ] **Step 4: Run tests to verify they pass**

Run (from `frontend/`): `npx vitest run src/shell/NavRail.test.jsx src/App.test.jsx`
Expected: PASS. Then run the whole frontend suite: `npx vitest run` — the shared-mock change must not break Board/Overview/Projects/Skills screen tests (they mock fetch themselves inside their own files, so they are unaffected).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/api.js frontend/src/shell/NavRail.jsx frontend/src/App.jsx frontend/src/shell/NavRail.test.jsx frontend/src/App.test.jsx
git commit -m "feat: wire config into the shell — screen toggles, stable nav hints, motion and accent"
```

---

### Task 4: Settings CSS block

**Files:**
- Modify: `frontend/src/styles/atlas.css`

**Interfaces:**
- Produces: `.setwrap`, `.setsec`, `.setrow`, `.tog`, `.conn`, `.btn` (+`.ghost`/`.on`/`.pri`), `.swatches`, `.sw`, `.seg`, `.hint` — consumed by Task 5.

- [ ] **Step 1–2: No automated CSS test** (consistent with Phases A–D; visually verified in Task 6).

- [ ] **Step 3: Add the CSS block**

In `frontend/src/styles/atlas.css`, insert the following immediately after the end of the `/* ============ SKILLS ============ */` block (after the `.skrow .ct{...}` line) and before `/* ============ STUB (unbuilt screens) ============ */`:

```css
/* ============ SETTINGS ============ */
.setwrap{max-width:820px;display:flex;flex-direction:column;gap:16px}
.setsec{border:1px solid var(--line);border-radius:16px;background:var(--panel);overflow:hidden}
.setsec>.h{padding:15px 18px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:10px}
.setsec>.h b{font-size:14px}.setsec>.h .eyebrow{margin-left:auto}
.setrow{display:flex;align-items:center;gap:14px;padding:14px 18px;border-top:1px solid var(--line)}
.setrow:first-of-type{border-top:0}
.setrow .lbl{flex:1}.setrow .lbl b{font-size:13.5px;font-weight:600}.setrow .lbl p{font-size:11.5px;color:var(--faint);margin-top:2px}
.tog{width:44px;height:26px;border-radius:14px;background:var(--line2);position:relative;transition:.3s;flex:0 0 44px}
.tog::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.3s var(--e)}
.tog.on{background:var(--teal)}.tog.on::after{left:21px}
.conn{display:flex;align-items:center;gap:12px;padding:14px 18px;border-top:1px solid var(--line)}
.conn .ci{width:36px;height:36px;border-radius:9px;display:grid;place-items:center;font-family:var(--mono);font-weight:800;font-size:14px}
.conn .lbl{flex:1}.conn .lbl b{font-size:13.5px}.conn .lbl p{font-family:var(--mono);font-size:10.5px;color:var(--faint);margin-top:2px}
.btn{padding:7px 14px;border-radius:9px;font-size:12.5px;font-weight:600;border:1px solid var(--line2);background:var(--elev)}
.btn.ghost{color:var(--dim)} .btn.on{color:var(--good);border-color:transparent;background:color-mix(in srgb,var(--good) 14%,transparent);cursor:default}
.btn.pri{background:var(--amber);color:var(--ink);border-color:var(--amber)}
.swatches{display:flex;gap:9px}
.sw{width:28px;height:28px;border-radius:8px;border:2px solid transparent;cursor:pointer}
.sw.on{border-color:var(--text)}
.seg{display:flex;border:1px solid var(--line2);border-radius:9px;overflow:hidden}
.seg button{padding:6px 13px;font-size:12px;color:var(--dim)}
.seg button.on{background:var(--elev2);color:var(--text)}
.hint{margin-top:14px;font-family:var(--mono);font-size:11px;color:var(--faint);display:flex;align-items:center;gap:7px}
```

This is a byte-for-byte copy of the prototype's SETTINGS block (`docs/design/atlas-prototype.html` lines 203–227) with NO changes. (`.tog` and `.sw` will be rendered as `<button>` elements in Task 5 for accessibility; the global `button{border:0;background:none}` reset at the top of atlas.css means they render identically to the prototype's `<div>`/`<span>`. `.sw` sets its own `border:2px solid transparent`, which wins over the reset.)

- [ ] **Step 4: Verify the build still succeeds**

Run: `npm --prefix frontend run build` (from repo root)
Expected: `vite build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles/atlas.css
git commit -m "feat: add Atlas settings stylesheet"
```

---

### Task 5: Real Settings screen

**Files:**
- Modify: `frontend/src/screens/Settings.jsx` (replace the stub entirely)
- Create: `frontend/src/screens/Settings.test.jsx`

**Interfaces:**
- Consumes: `config`, `onSaveConfig(patch)`, `themeMode`, `onThemeMode(mode)` props from Task 3's App wiring. No fetching inside the component — App owns config state.
- Produces: the full Settings screen (Agents / Screens / Appearance sections + footer hint).

- [ ] **Step 1: Write the failing tests**

Create `frontend/src/screens/Settings.test.jsx`:

```jsx
import { render, screen, fireEvent } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Settings from './Settings';

const CONFIG = {
  features: { insights: true, projects: true, board: false, skills: true, cost: true },
  motion: 'reduced',
  theme: 'dark',
  accent: '#37C9C0',
  tokenTarget: 20000000,
  scanOptOut: [],
};

function renderSettings(overrides = {}) {
  const props = {
    config: CONFIG,
    onSaveConfig: vi.fn(),
    themeMode: 'dark',
    onThemeMode: vi.fn(),
    ...overrides,
  };
  render(<Settings {...props} />);
  return props;
}

test('shows a loading state until config arrives', () => {
  renderSettings({ config: null });
  expect(screen.getByText(/Loading your settings/i)).toBeInTheDocument();
});

test('renders screen toggles reflecting config, and toggling saves a patch', () => {
  const { onSaveConfig } = renderSettings();
  const board = screen.getByRole('switch', { name: 'Board' });
  expect(board).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('switch', { name: 'Skills' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(board);
  expect(onSaveConfig).toHaveBeenCalledWith({ features: { board: true } });
});

test('theme segment reflects the current mode and switches it', () => {
  const { onThemeMode } = renderSettings({ themeMode: 'dark' });
  expect(screen.getByRole('button', { name: 'Dark' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
  expect(onThemeMode).toHaveBeenCalledWith('auto');
});

test('accent swatches mark the saved accent and save a new one', () => {
  const { onSaveConfig } = renderSettings();
  expect(screen.getByRole('button', { name: 'Accent #37C9C0' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Accent #F4547E' }));
  expect(onSaveConfig).toHaveBeenCalledWith({ accent: '#F4547E' });
});

test('motion segment reflects config and saves a change', () => {
  const { onSaveConfig } = renderSettings();
  expect(screen.getByRole('button', { name: 'Reduced' }).className).toContain('on');
  fireEvent.click(screen.getByRole('button', { name: 'Off' }));
  expect(onSaveConfig).toHaveBeenCalledWith({ motion: 'off' });
});

test('shows Claude as connected and other agents as future work — no fake connect buttons', () => {
  renderSettings();
  expect(screen.getByText('✓ Connected')).toBeInTheDocument();
  expect(screen.getAllByText('Ships in Phase F')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: /^Connect$/ })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run (from `frontend/`): `npx vitest run src/screens/Settings.test.jsx`
Expected: FAIL — the stub renders "Not built yet" and none of the controls exist.

- [ ] **Step 3: Implement**

Replace `frontend/src/screens/Settings.jsx` entirely:

```jsx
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
  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Customize</div>
        <h1>Settings</h1>
        <p>Connect your agents, shape every screen, and make Atlas yours. Read-only over agent data — always.</p>
      </div>
    </div>
  );

  if (!config) return <>{head}<p className="mut">Loading your settings…</p></>;

  const features = config.features || {};
  const accent = config.accent || ACCENTS[0];
  const motion = config.motion || 'full';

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
            <span className="btn ghost">Ships in Phase F</span>
          </div>
          <div className="conn">
            <div className="ci" style={{ background: 'color-mix(in srgb,var(--gemini) 20%,transparent)', color: 'var(--gemini)' }}>G</div>
            <div className="lbl"><b>Gemini</b><p>~/.gemini/history</p></div>
            <span className="btn ghost">Ships in Phase F</span>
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
      <div className="hint">◇ Atlas only ever reads your agent logs — it never writes to them. Your overrides live in ~/.claude-dashboard/</div>
    </>
  );
}
```

Documented deviations from the prototype markup:
- Codex/Gemini "Connect" buttons → non-interactive "Ships in Phase F" tags (no-fabrication: a Connect button that does nothing would be fake UI; real connection ships with Phase F's adapter layer).
- "Add adapter · Browse…" row omitted entirely (same reason — nothing to browse yet).
- Footer hint says `~/.claude-dashboard/` (the real state dir), not the prototype's `~/.atlas/`.
- `.tog` and `.sw` are `<button>`s with `role="switch"`/`aria-label` instead of `<div>`/`<span>` (accessibility; visually identical via the global button reset).
- The prototype's Screens section listed a fixed set — ours maps Overview→`insights` and adds nothing new.

- [ ] **Step 4: Run tests to verify they pass**

Run (from `frontend/`): `npx vitest run src/screens/Settings.test.jsx`
Expected: PASS (all 6 tests). Then `npx vitest run` — full suite green.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Settings.jsx frontend/src/screens/Settings.test.jsx
git commit -m "feat: build the real Atlas Settings screen"
```

---

### Task 6: Full-suite check and live verification

**Files:** None (verification only; fix-and-recheck if issues found).

- [ ] **Step 1: Run everything**

```bash
npm test
npm --prefix frontend run build
(cd frontend && npx vitest run)
```

Expected: all backend suites pass, build succeeds, all frontend tests pass.

- [ ] **Step 2: Start the server and verify the API effects**

```bash
node server/index.js &
curl -s -X POST http://localhost:4173/api/config -H 'Content-Type: application/json' -d '{"features":{"cost":false}}' | python3 -m json.tool
curl -s http://localhost:4173/api/overview | python3 -c "import json,sys; print('cost:', json.load(sys.stdin)['cost'])"
curl -s -X POST http://localhost:4173/api/config -H 'Content-Type: application/json' -d '{"features":{"cost":true}}' > /dev/null
```

Expected: config POST echoes `cost: false`; overview then shows `cost: None`; restore afterwards.

- [ ] **Step 3: Verify live in the browser**

Using the Browser MCP tools against `http://localhost:4173`:
- Navigate to Settings (press `5`/click). Confirm all three sections render, toggles reflect real config.
- Toggle Board OFF: Board disappears from the nav, remaining hints keep their original numbers (Skills still `4`), pressing `3` does nothing. Toggle it back ON.
- Toggle Cost estimates OFF: Overview's "Est. cost" stat and Projects' `$` amounts disappear (check both screens). Toggle back ON.
- Click a non-default accent swatch: nav's active marker / gauge / accent-tinted elements change color immediately; reload the page — the accent persists (config round-trip). Set back to default; confirm the inline override is removed (light-theme amber must still differ from dark's).
- Theme segment: Dark/Light/Auto each apply; Auto removes `data-theme` from `<html>`.
- Motion segment: set Off, navigate to Projects — cards no longer animate on hover (framer-motion path disabled).
- `read_console_messages` — no errors. Check for layout overflow in `.setwrap`.
- Confirm `~/.claude` has no writes: `find ~/.claude -newer /tmp/marker -type f` style check (create the marker before this step), and confirm `~/.claude-dashboard/config.json` contains the saved keys.

- [ ] **Step 4: Commit the verification**

```bash
git commit --allow-empty -m "chore: verify Atlas Settings against the live app"
```

## Self-Review Notes

- **Spec coverage:** Agents connection rows (Task 5; honest not-connected state until Phase F), per-screen + heavy-feature toggles (Tasks 1–3, 5 — screens plus `cost`), theme/accent/motion appearance (Tasks 3, 5), read-only footer note (Task 5). The spec's "Add adapter" row is deliberately deferred to Phase F with the rest of the adapter model.
- **Known-issue resolution:** the NavRail hint desync logged since Phase A is fixed by design here (stable per-screen hints + guarded shortcuts), not left to chance — it had to land before screen toggles went live.
- **`theme` config key stays server-side-unused:** theme remains localStorage-backed via `useTheme` (both the TopBar toggle and Settings' segment drive the SAME hook instance owned by App, so they can't desync). Writing theme to server config as well would create two sources of truth for no user-visible gain.
- **Type consistency check:** `saveConfig` returns the full merged config (that's what `POST /api/config` responds with — verified against `server/routes/config.js`), so `applyConfig(await saveConfig(patch))` is sound. `features[t.key] === false` → patch flips to `true`; otherwise (true/undefined) → patch sets `false` — matches `isFeatureEnabled`'s `!== false` semantics everywhere.
