# BadBoard Phase F — Agent Adapter Layer + `/api/agents`

**Branch:** `feature/badboard-phase-f-agents`  
**Date:** 2026-07-17  
**Status:** Not started

## Goal

Make the Claude/Codex/Gemini switcher in TopBar functional end-to-end. Currently it's decorative (`useState('claude')` in App.jsx). After Phase F:

- `/api/agents` lists all three adapters with real detected connection state
- Switching agent in the UI calls `POST /api/config { agent: id }` and reloads the active screen with the new agent's data
- `~/.codex/sessions` is parsed into the same session shape as Claude (token totals from JSONL events)
- `~/.gemini/antigravity/conversations` is detected as connected but session data is not parsed (protobuf-encoded SQLite — capabilities.sessions = false)
- Settings Agents section shows real detected state instead of "Ships in Phase F" tags

## Real Data (verified pre-plan)

- `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` — 44 sessions present
  - `session_meta` event: `payload.id`, `payload.timestamp`, `payload.cwd`, `payload.model_provider` ("openai")
  - `event_msg/token_count` events (may be multiple per file — use LAST): `payload.info.total_token_usage.total_tokens`
  - input/output/cacheCreation/cacheRead always 0 in Codex format; attribute all tokens to `output` slot
  - Model key: `'codex'` (constant — model_provider = "openai" but no specific model name in events)
- `~/.gemini/antigravity/conversations/*.db` — 3 SQLite files with protobuf data; not parseable without schema
- Both dirs exist on this machine → both adapters report `connected: true`

## Architecture Decisions

1. **Active agent in config:** `config.agent` (default `'claude'`). All data routes call `getActiveSessions()` from `server/agents/registry.js` instead of `parseAllSessionsCached()` directly. No query params needed — routes are stateless over the config value.
2. **Board route stays Claude-only:** `GET /api/board` reads markdown files from project dirs, which is Claude-specific behaviour. When agent ≠ claude, `/api/board` returns `{ enabled: true, columns: [...empty] }` (Board screen shows empty state, not an error).
3. **Summary/claudeJson routes stay Claude-only:** `/api/summary` uses `loadClaudeJson` which is Claude-specific. No change for now.
4. **Gemini capabilities:** `{ sessions: false, tokens: false, skills: false, projects: false }`. `parseSessions()` returns `[]`.
5. **Session shape contract** (from `server/parsers/sessions.js` — all adapters return same shape):
   ```js
   {
     id: string,           // unique session identifier
     startTime: string,    // ISO timestamp or null
     durationMs: number,   // 0 if unknown
     tokens: { input: 0, output: N, cacheCreation: 0, cacheRead: 0 },
     models: { [name]: { input: 0, output: N, cacheCreation: 0, cacheRead: 0 } },
     filePaths: [],        // [] for Codex/Gemini (no file tracking)
     skills: {},           // {} for Codex/Gemini
   }
   ```
6. **Adapter interface** (plain JS object, not a class):
   ```js
   {
     id: 'claude' | 'codex' | 'gemini',
     label: 'Claude' | 'Codex' | 'Gemini',
     tint: '#F5B33F' | '#5EE6A8' | '#8B93FF',   // from design spec
     detect(): boolean,        // sync — checks if data paths exist
     parseSessions(): Promise<Session[]>,
     capabilities: { sessions: boolean, tokens: boolean, skills: boolean, projects: boolean }
   }
   ```

## Global Constraints

- **Read-only:** never write to `~/.claude`, `~/.codex`, or `~/.gemini`. Only write to `~/.claude-dashboard/` via `writeState`.
- Plain JS/JSX, CommonJS on the backend. No new npm dependencies.
- Absent/unknown agents MUST NOT crash any route — graceful empty state.
- All CSS values verbatim from `docs/design/atlas-prototype.html`; no new hardcoded hex values in components (use existing design tokens or declare constants).
- Agent tints from spec: `--claude: #F5B33F`, `--codex: #5EE6A8`, `--gemini: #8B93FF` — add to atlas.css in the Settings/Agents block where agent styles already live.
- TDD: write failing tests first, then implement.
- Verify against real data before marking done.

## Tasks

### Task 1 — Adapter interface + Claude adapter + registry skeleton

**Files:**
- `server/agents/claude.js` (new) — Claude adapter wrapping existing `parseAllSessionsCached`
- `server/agents/registry.js` (new) — `ADAPTERS` array, `getAdapter(id)`, `getActiveAdapter()`, `getActiveSessions()`
- `server/agents/__fixtures__/` (dir) — copy one existing test JSONL fixture
- `server/agents/claude.test.js` (new)
- `server/state/config.js` — add `agent: 'claude'` to `DEFAULT_CONFIG`

**Claude adapter:**
```js
// server/agents/claude.js
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { CLAUDE_PROJECTS } = require('../lib/paths');
const { clearRootCache } = require('../projects/discover');

const claude = {
  id: 'claude',
  label: 'Claude',
  tint: '#F5B33F',
  detect() {
    const fs = require('fs');
    return fs.existsSync(CLAUDE_PROJECTS);
  },
  async parseSessions() {
    clearRootCache();
    return parseAllSessionsCached(CLAUDE_PROJECTS);
  },
  capabilities: { sessions: true, tokens: true, skills: true, projects: true },
};

module.exports = claude;
```

**Registry:**
```js
// server/agents/registry.js
const { loadConfig } = require('../state/config');

const claude = require('./claude');
const codex = require('./codex');
const gemini = require('./gemini');

const ADAPTERS = [claude, codex, gemini];

function getAdapter(id) {
  return ADAPTERS.find((a) => a.id === id) || claude;
}

function getActiveAdapter() {
  return getAdapter(loadConfig().agent || 'claude');
}

async function getActiveSessions() {
  return getActiveAdapter().parseSessions();
}

module.exports = { ADAPTERS, getAdapter, getActiveAdapter, getActiveSessions };
```

**`server/state/config.js` change:** add `agent: 'claude'` after `tokenTarget` in `DEFAULT_CONFIG`.

**Tests for claude.js:**
```js
// server/agents/claude.test.js
const claude = require('./claude');

test('claude adapter has correct shape', () => {
  expect(claude.id).toBe('claude');
  expect(claude.label).toBe('Claude');
  expect(typeof claude.detect).toBe('function');
  expect(typeof claude.parseSessions).toBe('function');
  expect(claude.capabilities.sessions).toBe(true);
});

test('claude detect() returns boolean', () => {
  expect(typeof claude.detect()).toBe('boolean');
});
```

**TDD steps:**
1. Write claude.test.js, run → fail (file doesn't exist)
2. Create claude.js, registry.js → pass
3. Add `agent` to DEFAULT_CONFIG
4. Run full backend suite → confirm no regression

**Commit:** `feat: add agent adapter interface — Claude adapter + registry`

---

### Task 2 — Codex adapter (real JSONL parsing)

**Files:**
- `server/agents/codex.js` (new)
- `server/agents/__fixtures__/codex-session.jsonl` (new — minimal fixture with session_meta + token_count events)
- `server/agents/codex.test.js` (new)

**Codex adapter:**
```js
// server/agents/codex.js
const fs = require('fs');
const path = require('path');
const os = require('os');

const CODEX_SESSIONS = path.join(os.homedir(), '.codex', 'sessions');

function parseCodexSession(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
  let id = null;
  let startTime = null;
  let totalTokens = 0;

  for (const line of lines) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'session_meta') {
        id = event.payload.id;
        startTime = event.payload.timestamp;
      }
      if (event.type === 'event_msg' && event.payload?.type === 'token_count') {
        const t = event.payload.info?.total_token_usage?.total_tokens;
        if (typeof t === 'number') totalTokens = t;
      }
    } catch (_) { /* skip malformed lines */ }
  }

  if (!id) return null;

  return {
    id,
    startTime,
    durationMs: 0,
    tokens: { input: 0, output: totalTokens, cacheCreation: 0, cacheRead: 0 },
    models: totalTokens > 0 ? { codex: { input: 0, output: totalTokens, cacheCreation: 0, cacheRead: 0 } } : {},
    filePaths: [],
    skills: {},
  };
}

function findSessionFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const year of fs.readdirSync(dir)) {
    const yearDir = path.join(dir, year);
    for (const month of fs.readdirSync(yearDir)) {
      const monthDir = path.join(yearDir, month);
      for (const day of fs.readdirSync(monthDir)) {
        const dayDir = path.join(monthDir, day);
        for (const file of fs.readdirSync(dayDir)) {
          if (file.endsWith('.jsonl')) results.push(path.join(dayDir, file));
        }
      }
    }
  }
  return results;
}

const codex = {
  id: 'codex',
  label: 'Codex',
  tint: '#5EE6A8',
  detect() {
    if (!fs.existsSync(CODEX_SESSIONS)) return false;
    const files = findSessionFiles(CODEX_SESSIONS);
    return files.length > 0;
  },
  async parseSessions() {
    const files = findSessionFiles(CODEX_SESSIONS);
    return files.map(parseCodexSession).filter(Boolean);
  },
  capabilities: { sessions: true, tokens: true, skills: false, projects: false },
};

module.exports = codex;
```

**Fixture** (`server/agents/__fixtures__/codex-session.jsonl`):
```
{"timestamp":"2026-07-15T10:00:00.000Z","type":"session_meta","payload":{"id":"test-session-1","timestamp":"2026-07-15T10:00:00.000Z","cwd":"/Users/test","model_provider":"openai"}}
{"timestamp":"2026-07-15T10:01:00.000Z","type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":0,"cached_input_tokens":0,"output_tokens":0,"total_tokens":1234}}}}
{"timestamp":"2026-07-15T10:02:00.000Z","type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":0,"cached_input_tokens":0,"output_tokens":0,"total_tokens":5678}}}}
```

**Tests** (`server/agents/codex.test.js`):
```js
const path = require('path');
const codex = require('./codex');
// Test parseCodexSession directly using the fixture
const { parseCodexSession } = ... // export it for testing

const FIXTURE = path.join(__dirname, '__fixtures__/codex-session.jsonl');

test('parseCodexSession returns correct shape from fixture', () => {
  const session = parseCodexSession(FIXTURE);
  expect(session.id).toBe('test-session-1');
  expect(session.startTime).toBe('2026-07-15T10:00:00.000Z');
  expect(session.tokens.output).toBe(5678); // last token_count wins
  expect(session.models.codex.output).toBe(5678);
  expect(session.filePaths).toEqual([]);
  expect(session.skills).toEqual({});
});

test('codex adapter has correct shape', () => {
  expect(codex.id).toBe('codex');
  expect(codex.tint).toBe('#5EE6A8');
  expect(codex.capabilities.sessions).toBe(true);
  expect(codex.capabilities.skills).toBe(false);
});

test('codex detect() returns boolean', () => {
  expect(typeof codex.detect()).toBe('boolean');
});
```

Note: `parseCodexSession` must be exported from `codex.js` (add to `module.exports`) for testing. Production code uses it internally.

**TDD steps:** write failing tests → implement → pass → run full suite.

**Commit:** `feat: Codex adapter — parse ~/.codex/sessions JSONL`

---

### Task 3 — Gemini adapter (detect + graceful empty)

**Files:**
- `server/agents/gemini.js` (new)
- `server/agents/gemini.test.js` (new)

**Gemini adapter:**
```js
// server/agents/gemini.js
const fs = require('fs');
const path = require('path');
const os = require('os');

const GEMINI_CONVERSATIONS = path.join(os.homedir(), '.gemini', 'antigravity', 'conversations');

const gemini = {
  id: 'gemini',
  label: 'Gemini',
  tint: '#8B93FF',
  detect() {
    if (!fs.existsSync(GEMINI_CONVERSATIONS)) return false;
    return fs.readdirSync(GEMINI_CONVERSATIONS).some((f) => f.endsWith('.db'));
  },
  async parseSessions() {
    // SQLite files use protobuf encoding — not parseable without schema
    return [];
  },
  capabilities: { sessions: false, tokens: false, skills: false, projects: false },
};

module.exports = gemini;
```

**Tests:**
```js
const gemini = require('./gemini');

test('gemini adapter has correct shape', () => {
  expect(gemini.id).toBe('gemini');
  expect(gemini.tint).toBe('#8B93FF');
  expect(gemini.capabilities.sessions).toBe(false);
  expect(typeof gemini.detect).toBe('function');
});

test('gemini parseSessions() returns empty array', async () => {
  const sessions = await gemini.parseSessions();
  expect(sessions).toEqual([]);
});

test('gemini detect() returns boolean', () => {
  expect(typeof gemini.detect()).toBe('boolean');
});
```

**Commit:** `feat: Gemini adapter — detect-only (SQLite data not parseable)`

---

### Task 4 — `/api/agents` route + config wiring + route plumbing

**Files:**
- `server/routes/agents.js` (new)
- `server/routes/api.js` — swap `parseAllSessionsCached(CLAUDE_PROJECTS)` → `getActiveSessions()`; remove `clearRootCache()` calls from individual routes (registry handles it via Claude adapter)
- `server/app.js` — mount `/api/agents` route
- `server/agents/registry.test.js` (new) — test `getAdapter` fallback

**`GET /api/agents` response shape:**
```json
[
  { "id": "claude",  "label": "Claude",  "tint": "#F5B33F", "connected": true,  "capabilities": {...}, "active": true  },
  { "id": "codex",   "label": "Codex",   "tint": "#5EE6A8", "connected": true,  "capabilities": {...}, "active": false },
  { "id": "gemini",  "label": "Gemini",  "tint": "#8B93FF", "connected": true,  "capabilities": {...}, "active": false }
]
```

**`server/routes/agents.js`:**
```js
const express = require('express');
const { ADAPTERS, getActiveAdapter } = require('../agents/registry');
const { loadConfig } = require('../state/config');

const router = express.Router();

router.get('/', (req, res) => {
  const activeId = loadConfig().agent || 'claude';
  const result = ADAPTERS.map((a) => ({
    id: a.id,
    label: a.label,
    tint: a.tint,
    connected: a.detect(),
    capabilities: a.capabilities,
    active: a.id === activeId,
  }));
  res.json(result);
});

module.exports = router;
```

**`server/app.js` change:** add `app.use('/api/agents', require('./routes/agents'));`

**`server/routes/api.js` changes:**
- Add `const { getActiveSessions } = require('../agents/registry');` at top
- Replace every `parseAllSessionsCached(CLAUDE_PROJECTS)` call with `getActiveSessions()`
- Remove standalone `clearRootCache()` calls that were paired with sessions (the Claude adapter's `parseSessions()` calls `clearRootCache()` internally)
- Board route: no change (it never called `parseAllSessionsCached`)

**`server/agents/registry.test.js`:**
```js
const { getAdapter, ADAPTERS } = require('./registry');

test('getAdapter falls back to claude for unknown id', () => {
  const a = getAdapter('unknown-agent-xyz');
  expect(a.id).toBe('claude');
});

test('all adapters have required shape', () => {
  for (const a of ADAPTERS) {
    expect(typeof a.id).toBe('string');
    expect(typeof a.detect).toBe('function');
    expect(typeof a.parseSessions).toBe('function');
    expect(typeof a.capabilities).toBe('object');
  }
});
```

**TDD steps:**
1. Write registry.test.js and a minimal agents route test
2. Implement agents.js, update app.js, update api.js
3. Run backend suite — confirm all 100+ tests pass (including old routes that now call getActiveSessions)

**Commit:** `feat: /api/agents route + plumb active adapter through data routes`

---

### Task 5 — Frontend: live AgentSwitcher + App wiring + Settings agents section

**Files:**
- `frontend/src/api.js` — add `fetchAgents()` → `GET /api/agents`
- `frontend/src/shell/AgentSwitcher.jsx` — replace static AGENTS array with live data from `fetchAgents()`; show tint via inline `--agent-tint` var; show connected badge; on click call `onSaveConfig({ agent: id })`
- `frontend/src/App.jsx` — pass `onSaveConfig` through to AgentSwitcher via TopBar; read `config.agent` to seed initial active agent; `onAgent` handler calls `handleSaveConfig({ agent: id })`
- `frontend/src/shell/TopBar.jsx` — pass `agents` prop and `onSaveConfig` through
- `frontend/src/styles/atlas.css` — add `.c-codex` and `.c-gemini` agent tint rules; ensure `--codex: #5EE6A8` and `--gemini: #8B93FF` are in the token set
- `frontend/src/screens/Settings.jsx` — replace the "Ships in Phase F" tag on Codex/Gemini with a live connected/disconnected badge based on `config.agents` (receive as prop from App)
- `frontend/src/shell/AgentSwitcher.test.jsx` — update to mock `fetchAgents()`, verify live data renders, verify tints, verify click calls onSaveConfig

**AgentSwitcher (new behaviour):**
```jsx
// frontend/src/shell/AgentSwitcher.jsx
import { useEffect, useState } from 'react';
import { fetchAgents } from '../api';

export default function AgentSwitcher({ active, onSelect }) {
  const [agents, setAgents] = useState([
    { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
    { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: false },
    { id: 'gemini', label: 'Gemini', tint: '#8B93FF', connected: false },
  ]);

  useEffect(() => {
    fetchAgents().then(setAgents).catch(() => { /* keep defaults */ });
  }, []);

  return (
    <div className="agents">
      {agents.map((a) => (
        <button
          key={a.id}
          className={`agent c-${a.id}${active === a.id ? ' on' : ''}`}
          style={{ '--agent-tint': a.tint }}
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
```

**`frontend/src/api.js` addition:**
```js
export async function fetchAgents() {
  const r = await fetch('/api/agents');
  if (!r.ok) throw new Error('agents failed');
  return r.json();
}
```

**`frontend/src/App.jsx` changes:**
- `onAgent(id)` → call `handleSaveConfig({ agent: id })` (already saves and re-applies config)
- After `applyConfig(cfg)`, seed `setAgent(cfg.agent || 'claude')`
- Pass `onSaveConfig={handleSaveConfig}` through TopBar → AgentSwitcher (instead of the current `onAgent` prop split)

Wait — the current flow is:
```
App.jsx → TopBar (agent, onAgent) → AgentSwitcher (active, onSelect)
```

After Phase F:
```
App.jsx → TopBar (agent, onAgent=handleAgent, onSaveConfig) → AgentSwitcher (active, onSelect, onSaveConfig)
```

Where `handleAgent(id)` calls `handleSaveConfig({ agent: id })`. Simplest: keep the existing `onAgent` prop chain, but `handleSaveConfig({ agent: id })` already handles the save + state update. So `onAgent` in App.jsx becomes:
```jsx
function handleAgent(id) {
  handleSaveConfig({ agent: id });
}
```
This is backward-compatible; no TopBar changes needed.

**Settings agents section** — replace "Ships in Phase F" span with live detected state:
The Settings component already receives `config` prop. But `config` doesn't include agents info. Pass `agents` as a separate prop, or do a one-time fetch inside Settings.

Simplest: add `fetchAgents()` inside Settings.jsx on mount (it already fetches `/api/config`). Store as local state.

OR: App.jsx fetches agents and stores in state, passes as `agents` prop to Settings only.

Go with: fetch inside Settings.jsx — it's simpler, consistent with how Skills/Overview/etc fetch their own data. No prop drilling.

**Settings.jsx agent rows change:**
```jsx
// Inside Settings component, alongside other state:
const [agents, setAgents] = useState([]);
useEffect(() => {
  fetchAgents().then(setAgents).catch(() => {});
}, []);

// Then in the Agents section, for each agent row:
const agentState = agents.find((a) => a.id === 'codex');
// Replace: <span className="btn ghost">Ships in Phase F</span>
// With:    agentState?.connected
//            ? <span className="badge good">Connected</span>
//            : <span className="badge mut">Not connected</span>
```

**CSS additions to atlas.css** (Settings/Agents area):
```css
/* Agent tint tokens */
:root { --codex: #5EE6A8; --gemini: #8B93FF; }
/* Dark theme already has --amber, --teal, --violet, --good, --warn, --crit */
.c-codex .d { background: var(--codex); }
.c-gemini .d { background: var(--gemini); }
```

Wait — the existing CSS may already have `.c-claude`, `.c-codex`, `.c-gemini` from the original spec. Let me check.

> **NOTE for implementer:** Check `frontend/src/styles/atlas.css` for existing `.c-claude`, `.c-codex`, `.c-gemini` rules before adding new ones. Add only what's missing.

**AgentSwitcher tests** (update `AgentSwitcher.test.jsx`):
```js
// Mock fetchAgents
vi.mock('../api', () => ({
  fetchAgents: vi.fn(() => Promise.resolve([
    { id: 'claude', label: 'Claude', tint: '#F5B33F', connected: true },
    { id: 'codex',  label: 'Codex',  tint: '#5EE6A8', connected: false },
  ])),
}));

test('renders agents from live data with tint styles', async () => {
  render(<AgentSwitcher active="claude" onSelect={vi.fn()} />);
  await waitFor(() => expect(screen.getByText('Codex')).toBeInTheDocument());
});

test('click on connected agent calls onSelect', async () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  await waitFor(() => screen.getByText('Claude'));
  fireEvent.click(screen.getByText('Claude'));
  expect(onSelect).toHaveBeenCalledWith('claude');
});

test('click on disconnected agent does not call onSelect', async () => {
  const onSelect = vi.fn();
  render(<AgentSwitcher active="claude" onSelect={onSelect} />);
  await waitFor(() => screen.getByText('Codex'));
  fireEvent.click(screen.getByText('Codex'));
  expect(onSelect).not.toHaveBeenCalled();
});
```

**Commit:** `feat: live AgentSwitcher — fetches /api/agents, switches via config, shows connected state`

---

### Task 6 — Live verification

After all tasks pass tests, verify in browser:
1. Navigate to `http://localhost:5173`
2. Run `curl http://localhost:4173/api/agents` — confirm all 3 adapters returned with real connected state
3. Verify TopBar shows Claude (active), Codex and Gemini buttons
4. Confirm Codex detected as connected (it exists at `~/.codex/sessions`)
5. Confirm Gemini detected as connected (it exists at `~/.gemini/antigravity/conversations`)
6. Switch to Codex — Overview should show Codex session stats (44 sessions, token totals from JSONL)
7. Switch back to Claude — Overview should show Claude's data
8. Go to Settings > Agents — should show real connected badges (not "Ships in Phase F")
9. Confirm no writes to `~/.claude`, `~/.codex`, or `~/.gemini`
10. Take screenshot for evidence

**Commit:** `chore: verify Phase F live — agent switching functional against real data`
