# Technical Stack & Architecture

**BadBoard** (formerly Claude Dashboard) is a multi-agent dashboard for analyzing Claude, Codex, and Gemini usage across projects. This document covers the architecture for contributors and explains how to add new agent adapters or extend the system.

## Overview

BadBoard aggregates session data from local AI agent logs (Claude Code, Codex, Gemini) and presents unified dashboards showing:
- Session summaries, streaks, and achievement tracking
- Per-project activity, tokens, and status
- Skill usage and family groupings
- Board-based task organization
- User preferences and configuration

The frontend is a **React + Vite** SPA; the backend is **Express.js** serving both API routes and static assets. Agents are **pluggable adapters** implementing a common interface over heterogeneous log formats.

---

## Frontend Stack

### Core Libraries
- **React 19** — UI components and hooks
- **Vite 8** — build tooling, dev server with HMR
- **Framer Motion 12** — motion primitives and animations
- **Tailwind CSS 4** — utility styling (configured but minimal use; system leans on CSS variables)
- **Vitest 4** + **React Testing Library** — component and integration tests

### Styling Approach: CSS Variables + Atlas Tokens

BadBoard does **not** rely on Tailwind utility classes. Instead, it uses **CSS custom properties** (variables) defined in `frontend/src/styles/atlas.css`:

```css
:root {
  --ink: #0A0E12;           /* darkest background */
  --panel: #0F151A;         /* panel backgrounds */
  --elev: #151D23;          /* elevation layer 1 */
  --elev2: #1A242B;         /* elevation layer 2 */
  --line: #1E2A31;          /* borders */
  --text: #E7EEF2;          /* text color */
  --dim: #8F9DA8;           /* muted text */
  --faint: #586771;         /* faint text */
  
  /* Accent colors */
  --amber: #F5B33F;         /* default accent (Claude) */
  --teal: #37C9C0;          /* secondary accent */
  --violet: #8B93FF;        /* accent 3 */
  
  /* Semantic colors */
  --good: #4ADE80;          /* success (green) */
  --warn: #FB923C;          /* warning (orange) */
  --crit: #F4547E;          /* critical (red) */
  
  /* Agent-specific tints */
  --claude: #F5B33F;
  --codex: #5EE6A8;
  --gemini: #8B93FF;
  
  /* Motion & typography */
  --e: cubic-bezier(.22, 1, .36, 1);  /* easing curve */
  --sans: "SF Pro Display", -apple-system, system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", monospace;
}

@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) { /* light mode overrides */ }
}
```

**Light/dark mode** is controlled via `data-theme` attribute on `<html>`:
- `useTheme(initial)` hook (in `frontend/src/theme/useTheme.js`) manages mode state
- `applyTheme(mode)` sets `root.setAttribute('data-theme', mode)` for CSS to respond
- Theme persists to `localStorage` under key `'badboard.theme'`

**Accent color override** works similarly: `App.jsx` applies `--amber` inline when user selects a non-default accent in Settings, allowing per-accent customization without Tailwind.

### Component Structure

```
frontend/src/
├── App.jsx              # Main shell, router state, config orchestration
├── api.js               # Fetch helpers (getJson, fetchSummary, fetchBoard, etc.)
├── theme/useTheme.js    # Light/dark mode hook
├── motion/
│   └── MotionProvider.jsx
│       MotionProvider   # Frames-Motion config, `useMotionLevel()` for reduced-motion
├── shell/
│   ├── NavRail.jsx      # Side navigation, screen switching (1-5 keyboard)
│   ├── TopBar.jsx       # Agent switcher, theme toggle, window gauge
│   └── AgentSwitcher.jsx # Agent picker UI
├── screens/
│   ├── Overview.jsx      # Summary stats, streak, XP/level
│   ├── Projects.jsx      # Per-project cards, status (active/dormant/archived)
│   ├── Board.jsx         # Kanban-style board of tasks from pending items
│   ├── Skills.jsx        # Skill family constellation map
│   ├── Settings.jsx      # Feature toggles, accent/motion/theme picker
│   └── skills/layout.js  # Pure math for skill map layout & colors
└── styles/
    └── atlas.css        # Complete design token system
```

**State management**: minimal — React hooks + prop drilling. `App.jsx` holds:
- `active` screen (useState)
- `agent` (claude/codex/gemini)
- `config` (user settings, feature flags, theme, accent, motion level)
- Theme mode via `useTheme`

Each screen receives `config`, `onSaveConfig(patch)` callbacks.

### Testing

**Vitest** configuration in `frontend/vite.config.js`:
- `environment: 'jsdom'`
- `setupFiles: './vitest.setup.js'` (loads `@testing-library/jest-dom`)
- Tests in `*.test.jsx` files colocated with components

Example structure:
```jsx
// Overview.test.jsx
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Overview from './Overview';

describe('Overview', () => {
  it('renders summary stats', () => {
    const mockConfig = { /* ... */ };
    render(<Overview config={mockConfig} themeMode="dark" />);
    expect(screen.getByText(/sessions/i)).toBeInTheDocument();
  });
});
```

---

## Backend Stack

### Core Libraries
- **Express.js 5** — HTTP server, routing, middleware
- **Node.js filesystem / path APIs** — read-only access to session logs and config
- **Jest 30** — server-side unit and integration tests

### Architecture: Express Routes + Adapters

The server is organized into functional layers:

```
server/
├── index.js                    # Express app, route registration
├── routes/
│   ├── api.js                 # GET /api/summary, /api/timeline, /api/skills
│   ├── board.js               # GET /api/board, POST /api/board/override
│   ├── projects.js            # GET /api/projects, POST /api/projects/override
│   ├── config.js              # GET /api/config, POST /api/config
│   ├── overview.js            # GET /api/overview
│   └── agents.js              # GET /api/agents (adapter status)
├── agents/
│   ├── registry.js            # ADAPTERS array, getActiveAdapter()
│   ├── claude.js              # Claude adapter
│   ├── codex.js               # Codex adapter
│   └── gemini.js              # Gemini adapter (minimal, SQLite not parseable)
├── parsers/
│   ├── sessions.js            # JSONL → {tokens, models, tools, filePaths, skills}
│   ├── sessionsCached.js      # Memoized wrapper for parseAllSessions
│   ├── claudeJson.js          # Parses ~/.claude/claude.json metadata
│   ├── skillCatalog.js        # Builds skill list with usage counts
│   ├── pluginCatalog.js       # Plugin usage aggregation
│   ├── installedPlugins.js    # ~/.claude/plugins/installed
│   └── pendingItems.js        # Markdown parser for board items
├── skills/
│   ├── family.js              # Skill ID → family (prefix before `:`)
│   └── enrich.js              # Link skills by co-occurrence, attach projects
├── projects/
│   ├── discover.js            # Touch file → project root detection (.git)
│   └── status.js              # Last-active → status (active/dormant/archived)
├── board/
│   ├── sources.js             # Find board.md files in projects
│   ├── parse.js               # Markdown → tasks, columns, overrides
│   └── state.js               # Save task overrides to disk
├── overview/
│   └── index.js               # Compute overview screen metrics
├── data/
│   └── pricing.js             # Real Anthropic per-model pricing
├── state/
│   ├── config.js              # User settings + feature toggles
│   ├── store.js               # ~/.claude-dashboard/ persistence
│   └── cache.js               # Mtime-based memoization
├── lib/
│   ├── paths.js               # Root paths (CLAUDE_PROJECTS, etc.)
│   └── statePaths.js          # Writable paths
└── aggregate.js               # Computations (XP, levels, streaks, achievements)
```

### Agent Adapter System

Agents are read-only adapters over heterogeneous local logs. Each adapter exports:

```javascript
const adapter = {
  // Unique identifier (shown in UI, URL param if needed)
  id: 'claude',
  
  // Human-readable label for UI
  label: 'Claude',
  
  // Brand color (hex) for accent in TopBar agent switcher
  tint: '#F5B33F',
  
  // Check if agent is installed/connected (paths exist, logs readable)
  detect() {
    return fs.existsSync(CLAUDE_PROJECTS);
  },
  
  // Return array of session objects: {sessionId, projectDir, startTime, endTime, tokens, models, tools, filePaths, skills}
  async parseSessions() {
    // Implement parsing logic (e.g., walk .jsonl files, parse each)
    return sessions;
  },
  
  // Feature flags: which data this agent can provide
  capabilities: {
    sessions: true,    // Has parsed session data
    tokens: true,      // Token counts are accurate
    skills: true,      // Skill usage tracked (Skill tool use)
    projects: true     // Project directory attribution
  }
};
```

**Builtin adapters:**

1. **Claude** (`server/agents/claude.js`)
   - Source: `~/.claude/projects/*/` (JSONL session logs)
   - Parser: `server/parsers/sessions.js` walks JSONL, extracts tokens/models/tools/skills
   - Capabilities: all true
   - Memoization: `parseAllSessionsCached` for speed

2. **Codex** (`server/agents/codex.js`)
   - Source: `~/.codex/sessions/YYYY/MM/DD/*.jsonl`
   - Parser: Custom `parseCodexSession` extracts minimal metadata (id, startTime, totalTokens)
   - Capabilities: sessions, tokens only (skills/projects = false)
   - Status: shipped as "not connected" unless files exist

3. **Gemini** (`server/agents/gemini.js`)
   - Source: `~/.gemini/antigravity/conversations/*.db` (SQLite protobuf format)
   - Parser: Not implemented (requires protobuf schema)
   - Capabilities: all false (detect() only)
   - Status: shipped as placeholder for future parsing

**Registry pattern** (`server/agents/registry.js`):
```javascript
const ADAPTERS = [claude, codex, gemini];

function getActiveAdapter() {
  return getAdapter(loadConfig().agent || 'claude');
}

async function getActiveSessions() {
  return getActiveAdapter().parseSessions();
}
```

Routes call `getActiveSessions()` to fetch data regardless of active agent.

### Data Flow: Requests to Aggregation

1. **Frontend** calls `fetchSummary()` → `GET /api/summary`
2. **Express route** (`routes/api.js`) calls `getActiveSessions()`
3. **Adapter** reads local logs and parses into session objects
4. **Parser** extracts tokens, models, tools, skills, file paths
5. **Aggregation** (`aggregate.js`) computes summary stats:
   - Token totals per session
   - XP/level calculation (1 XP per session, 50 per distinct skill, 1 XP per million tokens)
   - Streaks (contiguous days with activity)
   - Mascot state (energized/content/sleepy/dormant based on last active time)
6. **Response** sent to frontend as JSON

**Session object schema** (from parser):
```javascript
{
  sessionId: string,
  projectDir: string,        // discovered from touched files
  filePath: string,          // .jsonl file path (for board sources)
  startTime: ISO8601 string,
  endTime: ISO8601 string,
  durationMs: number,
  messageCount: number,
  tokens: {
    input: number,
    output: number,
    cacheCreation: number,
    cacheRead: number
  },
  models: {
    'claude-3-5-sonnet-20241022': {input: X, output: Y, cacheCreation: Z, cacheRead: W},
    // ... per-model breakdown
  },
  tools: {
    'Read': 42,
    'Bash': 15,
    // ... tool use counts
  },
  filePaths: ['/path/to/file', ...],  // absolute paths touched in session
  skills: {
    'hyperfames': 3,
    'debug': 1
    // ... skill name → usage count
  }
}
```

### State & Configuration

**Writable state** lives in `~/.claude-dashboard/` (overridable via `DASHBOARD_STATE_OVERRIDE`):

- `config.json` — user settings
  ```json
  {
    "agent": "claude",
    "accent": "#F5B33F",
    "motion": 1,
    "theme": "dark",
    "features": {
      "insights": true,
      "projects": true,
      "board": true,
      "skills": true
    }
  }
  ```
- `board-overrides.json` — task column/status changes
- `project-overrides.json` — manual project status edits

All writes are sandboxed to `DASHBOARD_STATE_OVERRIDE` root; no writes to `~/.claude` or user data directories.

### Caching

Two cache patterns:

1. **Mtime-based memoization** (`server/cache.js`):
   ```javascript
   // Cache sessions if .jsonl files haven't changed
   const cache = new Map();
   const mtime = fs.statSync(filePath).mtimeMs;
   if (cache.has(filePath) && cache.get(filePath).mtime === mtime) {
     return cache.get(filePath).data;
   }
   ```

2. **Request-time cache clearing**:
   - Adapters call `clearRootCache()` before parsing to ensure fresh file discovery
   - Per-route decisions on whether to cache or fetch live

### Testing

**Jest** configuration (`jest.config.js`):
```javascript
module.exports = { roots: ['<rootDir>/server'] };
```

**Test structure**:
```javascript
// server/routes/api.test.js
const request = require('supertest');
const app = require('../index');

describe('/api/summary', () => {
  it('returns session summary', async () => {
    const res = await request(app).get('/api/summary');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('sessions');
    expect(res.body).toHaveProperty('tokens');
  });
});
```

**Fixtures** (in `server/__fixtures__/`, `server/parsers/__fixtures__/`):
- Minimal session JSONL files
- Sample config.json
- Mock adapter responses

---

## Data Flows: Key Scenarios

### Scenario 1: User Opens Overview

```
Frontend (App.jsx)
  → useEffect: fetchConfig()
  → Backend: GET /api/config
  → server/state/config.js: loadConfig()
  → localStorage: theme preference, server-side: features, accent, motion

Frontend (Overview.jsx)
  → useEffect: fetchSummary()
  → Backend: GET /api/summary
  → server/routes/api.js → getActiveSessions()
  → server/agents/registry.js: getActiveAdapter()
  → server/agents/claude.js: parseSessions()
  → server/parsers/sessionsCached.js: parseAllSessionsCached()
  → server/parsers/sessions.js: parseSessionFile() for each JSONL
  → aggregate.js: computeSummary(sessions) → {sessions, tokens}
  → aggregate.js: computeStreak(sessions) → consecutive active days
  → aggregate.js: xpFor(sessions, distinctSkills) → XP calculation
  → Frontend renders stat cards with stats
```

### Scenario 2: User Switches Agent

```
Frontend (TopBar.jsx)
  → AgentSwitcher: user clicks "Codex"
  → App.jsx: handleSaveConfig({agent: 'codex'})
  → Backend: POST /api/config { agent: 'codex' }
  → server/state/config.js: saveConfig() → write to ~/.claude-dashboard/config.json
  → Response includes updated config
  → Frontend: all screens re-key and refetch (key={active}-{agent})
  → GET /api/summary with Codex adapter active
  → Codex parser returns simpler session objects (no skills/projects)
  → Overview renders, some fields may be null/empty
```

### Scenario 3: Adding a New Adapter (Hypothetical)

1. Create `server/agents/myagent.js`:
   ```javascript
   const myagent = {
     id: 'myagent',
     label: 'My Agent',
     tint: '#AABBCC',
     detect() {
       return fs.existsSync(path.join(os.homedir(), '.myagent', 'sessions'));
     },
     async parseSessions() {
       // Walk ~./myagent/sessions, parse format, return session objects
     },
     capabilities: { sessions: true, tokens: true, skills: false, projects: false }
   };
   module.exports = myagent;
   ```

2. Register in `server/agents/registry.js`:
   ```javascript
   const myagent = require('./myagent');
   const ADAPTERS = [claude, codex, gemini, myagent];
   ```

3. Test `server/agents/myagent.test.js` with fixtures.

4. Frontend automatically discovers via `GET /api/agents` (lists all ADAPTERS).

---

## Styling & Motion

### CSS Variable Consumption

Components use variables directly in class definitions:

```css
.card {
  background: var(--elev);
  border: 1px solid var(--line);
  color: var(--text);
  border-radius: var(--r);  /* 14px */
}

.card:hover {
  background: var(--elev2);
}

@media (prefers-color-scheme: light) {
  /* Light mode overrides applied by :root[data-theme="light"] rules */
}
```

No Tailwind classes; pure CSS.

### Motion Levels

`frontend/src/motion/MotionProvider.jsx` provides `useMotionLevel()` hook:
```javascript
const { level } = useMotionLevel();  // 0 = off, 1 = default, 2 = enhanced
```

Used in components to conditionally apply Framer Motion:
```jsx
import { motion } from 'framer-motion';

export function CardGrid({items}) {
  const { level } = useMotionLevel();
  
  return (
    <motion.div
      initial={level ? {opacity: 0, y: 10} : undefined}
      animate={{opacity: 1, y: 0}}
      transition={{duration: level ? 0.5 : 0}}
    >
      {/* cards */}
    </motion.div>
  );
}
```

Respects `prefers-reduced-motion` via media query in atlas.css.

---

## Building & Deploying

### Development

```bash
cd ~/ClaudeDashboard

# Terminal 1: backend at :4173
npm run dev:server

# Terminal 2: frontend Vite at :5173 (proxies /api to :4173)
npm run dev:frontend

# Or both together (requires concurrently):
npm run dev
```

Vite proxies `/api` requests to Express in `frontend/vite.config.js`:
```javascript
server: {
  proxy: {
    '/api': 'http://localhost:4173'
  }
}
```

### Production Build

```bash
npm run build:frontend    # Vite: frontend → frontend/dist/
npm start                 # Express serves frontend/dist/ at /
```

Express serves static assets and falls back to `index.html` for SPA routing.

### Testing

```bash
# Backend tests (Jest)
npm test

# Frontend tests (Vitest)
cd frontend && npx vitest run

# Or with watch:
cd frontend && npx vitest
```

---

## Common Extension Points

### 1. Add a New Route

1. Create `server/routes/mynew.js`
2. Call `getActiveSessions()` to get data from active agent
3. Register in `server/index.js`: `app.use('/api/mynew', require('./routes/mynew'))`

### 2. Add a New Screen

1. Create `frontend/src/screens/MyScreen.jsx`
2. Import in `App.jsx`, add to `VIEWS` and `SCREENS`
3. Add feature toggle to `server/state/config.js` defaults if needed
4. Add API route to backend

### 3. Add a New Data Aggregation

1. Add function to `server/aggregate.js`
2. Call from route handler
3. Include in response JSON

### 4. Extend Agent Capabilities

- Modify adapter's `capabilities` object
- Update parser to extract new fields (e.g., add `projects` field to Codex adapter)
- Frontend automatically handles null values

---

## Known Limitations & TODOs

From `HANDOVER.md`:

- **Skill constellation map** caps at 6 colors (7th+ family reuses earlier color)
- **Board assembly not cached** — re-walks and re-parses every `.md` on each request
- **Achievements have no `unlockedAt`** — can't track which is newest
- **Settings save failures silent** — failed POST snaps UI back without feedback
- **Gemini adapter not implemented** — SQLite protobuf format requires schema
- **Codex adapter limited** — no skill or project tracking yet

---

## References

- `HANDOVER.md` — project status, next phases, open items
- `docs/superpowers/specs/2026-07-16-atlas-redesign-design.md` — full design spec
- `docs/design/atlas-prototype.html` — visual reference (CSS/markup canonical source)
- `frontend/src/styles/atlas.css` — complete token system (start here for styling)
- `server/parsers/sessions.js` — session parsing logic (start here to understand data shapes)
- `server/agents/registry.js` — adapter loading (start here to add new agents)
