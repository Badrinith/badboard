# Claude Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local, gamified web dashboard (Node/Express backend + React frontend) that visualizes Claude Code activity read from `~/.claude/` and `~/.claude.json`.

**Architecture:** Express serves a small read-only JSON API (`/api/summary`, `/api/projects`, `/api/skills`, `/api/timeline`) backed by parsers for session JSONL transcripts and `~/.claude.json`, with an mtime-keyed cache so repeated reads of ~300MB of transcripts stay fast. A Vite/React frontend consumes that API across four screens: Home (mascot), Wrapped (recap carousel), Character (RPG sheet), Collection (Pokédex).

**Tech Stack:** Node.js, Express, Jest + Supertest (backend tests), React (Vite), Tailwind CSS, Framer Motion, Vitest + @testing-library/react (frontend smoke tests).

## Global Constraints

- Plain JavaScript only — no TypeScript, no build-step complexity beyond Vite's defaults.
- Server binds to `localhost` only; the app never makes outbound network calls.
- All filesystem access under `~/.claude*` is **read-only** — never write, delete, or modify anything there.
- Malformed/partial JSONL lines must be skipped, never crash the parser.
- Paths to `~/.claude` and `~/.claude.json` must be overridable via `CLAUDE_HOME_OVERRIDE` / `CLAUDE_JSON_OVERRIDE` env vars so tests run against fixtures, not the real machine.
- Backend port: `4173`. Frontend dev server: Vite default (`5173`), proxying `/api` to `4173`.

---

### Task 1: Backend scaffolding

**Files:**
- Create: `package.json`
- Create: `server/lib/paths.js`
- Create: `server/index.js`
- Create: `server/index.test.js`
- Create: `.gitignore`

**Interfaces:**
- Produces: `CLAUDE_HOME`, `CLAUDE_PROJECTS`, `CLAUDE_JSON_PATH`, `INSTALLED_PLUGINS_PATH` (strings) exported from `server/lib/paths.js` — every later backend file imports paths from here, never hardcodes them.
- Produces: `server/index.js` exports the Express `app` (for supertest) and only calls `app.listen(...)` when run directly (`require.main === module`).

- [ ] **Step 1: Init project and install dependencies**

```bash
cd ~/ClaudeDashboard
npm init -y
npm install express
npm install -D jest supertest concurrently
```

- [ ] **Step 2: Write `.gitignore`**

```
node_modules/
frontend/dist/
frontend/node_modules/
```

- [ ] **Step 3: Write `server/lib/paths.js`**

```js
const os = require('os');
const path = require('path');

const CLAUDE_HOME = process.env.CLAUDE_HOME_OVERRIDE || path.join(os.homedir(), '.claude');
const CLAUDE_PROJECTS = path.join(CLAUDE_HOME, 'projects');
const CLAUDE_JSON_PATH = process.env.CLAUDE_JSON_OVERRIDE || path.join(os.homedir(), '.claude.json');
const INSTALLED_PLUGINS_PATH = path.join(CLAUDE_HOME, 'plugins', 'installed_plugins.json');

module.exports = { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH, INSTALLED_PLUGINS_PATH };
```

- [ ] **Step 4: Write the failing test for the server**

```js
// server/index.test.js
const request = require('supertest');
const app = require('./index');

test('GET /api/health returns ok', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `npx jest server/index.test.js`
Expected: FAIL — `Cannot find module './index'` or 404 on `/api/health`.

- [ ] **Step 6: Write `server/index.js`**

```js
const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 4173;

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, '..', 'frontend', 'dist')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '..', 'frontend', 'dist', 'index.html'), (err) => {
    if (err) next();
  });
});

if (require.main === module) {
  app.listen(PORT, 'localhost', () => {
    console.log(`Claude Dashboard running at http://localhost:${PORT}`);
  });
}

module.exports = app;
```

- [ ] **Step 7: Run test to verify it passes**

Run: `npx jest server/index.test.js`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json .gitignore server/
git commit -m "chore: scaffold Express backend with health check"
```

---

### Task 2: Session JSONL parser

**Files:**
- Create: `server/parsers/sessions.js`
- Create: `server/parsers/sessions.test.js`
- Create: `server/parsers/__fixtures__/sample-session.jsonl`
- Create: `server/parsers/__fixtures__/malformed-session.jsonl`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `parseSessionFile(filePath): Promise<Session>` and `parseAllSessions(projectsRoot): Promise<Session[]>`, where `Session = { sessionId, projectDir, filePath, startTime, endTime, durationMs, messageCount, tokens: { input, output, cacheCreation, cacheRead } }`. Later tasks (3, 5, 6) rely on exactly these field names.

- [ ] **Step 1: Write fixture files**

```jsonl
// server/parsers/__fixtures__/sample-session.jsonl
{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}
{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-1","cwd":"/Users/test/proj","message":{"usage":{"input_tokens":10,"output_tokens":20,"cache_creation_input_tokens":5,"cache_read_input_tokens":3}}}
{"type":"user","timestamp":"2026-07-01T10:05:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}
{"type":"assistant","timestamp":"2026-07-01T10:05:10.000Z","sessionId":"sess-1","cwd":"/Users/test/proj","message":{"usage":{"input_tokens":15,"output_tokens":25,"cache_creation_input_tokens":0,"cache_read_input_tokens":100}}}
```

```jsonl
// server/parsers/__fixtures__/malformed-session.jsonl
{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-2","cwd":"/Users/test/proj2"}
this is not valid json
{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-2","cwd":"/Users/test/proj2","message":{"usage":{"input_tokens":1,"output_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}
```

- [ ] **Step 2: Write the failing test**

```js
// server/parsers/sessions.test.js
const path = require('path');
const { parseSessionFile } = require('./sessions');

test('parses token totals and time bounds from a session file', async () => {
  const file = path.join(__dirname, '__fixtures__', 'sample-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.sessionId).toBe('sess-1');
  expect(session.projectDir).toBe('/Users/test/proj');
  expect(session.messageCount).toBe(4);
  expect(session.tokens).toEqual({ input: 25, output: 45, cacheCreation: 5, cacheRead: 103 });
  expect(session.startTime).toBe('2026-07-01T10:00:00.000Z');
  expect(session.endTime).toBe('2026-07-01T10:05:10.000Z');
  expect(session.durationMs).toBe(310000);
});

test('skips malformed lines without throwing', async () => {
  const file = path.join(__dirname, '__fixtures__', 'malformed-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.sessionId).toBe('sess-2');
  expect(session.messageCount).toBe(2);
  expect(session.tokens.input).toBe(1);
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx jest server/parsers/sessions.test.js`
Expected: FAIL — `Cannot find module './sessions'`

- [ ] **Step 4: Write `server/parsers/sessions.js`**

```js
const fs = require('fs');
const path = require('path');
const readline = require('readline');

async function parseSessionFile(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let sessionId = null;
  let projectDir = null;
  let startTime = null;
  let endTime = null;
  let messageCount = 0;
  const tokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };

  for await (const line of rl) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch (err) {
      continue;
    }

    if (!sessionId && entry.sessionId) sessionId = entry.sessionId;
    if (!projectDir && entry.cwd) projectDir = entry.cwd;

    if (entry.timestamp) {
      if (!startTime || entry.timestamp < startTime) startTime = entry.timestamp;
      if (!endTime || entry.timestamp > endTime) endTime = entry.timestamp;
    }

    if (entry.type === 'user' || entry.type === 'assistant') {
      messageCount += 1;
    }

    const usage = entry.message && entry.message.usage;
    if (usage) {
      tokens.input += usage.input_tokens || 0;
      tokens.output += usage.output_tokens || 0;
      tokens.cacheCreation += usage.cache_creation_input_tokens || 0;
      tokens.cacheRead += usage.cache_read_input_tokens || 0;
    }
  }

  if (!sessionId) sessionId = path.basename(filePath, '.jsonl');
  if (!projectDir) projectDir = decodeProjectFolder(path.basename(path.dirname(filePath)));

  return {
    sessionId,
    projectDir,
    filePath,
    startTime,
    endTime,
    durationMs: startTime && endTime ? new Date(endTime) - new Date(startTime) : 0,
    messageCount,
    tokens,
  };
}

function decodeProjectFolder(folderName) {
  return folderName.startsWith('-') ? folderName.replace(/-/g, '/') : folderName;
}

async function parseAllSessions(projectsRoot) {
  if (!fs.existsSync(projectsRoot)) return [];
  const projectFolders = fs
    .readdirSync(projectsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  const sessions = [];
  for (const folder of projectFolders) {
    const folderPath = path.join(projectsRoot, folder);
    const files = fs.readdirSync(folderPath).filter((f) => f.endsWith('.jsonl'));
    for (const file of files) {
      const full = path.join(folderPath, file);
      try {
        sessions.push(await parseSessionFile(full));
      } catch (err) {
        continue;
      }
    }
  }
  return sessions;
}

module.exports = { parseSessionFile, parseAllSessions, decodeProjectFolder };
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx jest server/parsers/sessions.test.js`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/parsers/sessions.js server/parsers/sessions.test.js server/parsers/__fixtures__
git commit -m "feat: parse session JSONL files into token/time-bounded summaries"
```

---

### Task 3: mtime-keyed file cache

**Files:**
- Create: `server/cache.js`
- Create: `server/cache.test.js`
- Create: `server/parsers/sessionsCached.js`
- Create: `server/parsers/sessionsCached.test.js`

**Interfaces:**
- Consumes: `parseSessionFile` from Task 2 (`server/parsers/sessions.js`).
- Produces: `createFileCache(): { get(filePath), set(filePath, value) }` and `parseAllSessionsCached(projectsRoot): Promise<Session[]>` (same `Session` shape as Task 2). Task 6 (API routes) calls `parseAllSessionsCached`, never `parseAllSessions` directly.

- [ ] **Step 1: Write the failing test for the cache**

```js
// server/cache.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createFileCache } = require('./cache');

test('returns cached value while mtime is unchanged, invalidates on write', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-test-'));
  const file = path.join(dir, 'a.txt');
  fs.writeFileSync(file, 'v1');

  const cache = createFileCache();
  expect(cache.get(file)).toBeUndefined();
  cache.set(file, { value: 'v1' });
  expect(cache.get(file)).toEqual({ value: 'v1' });

  fs.writeFileSync(file, 'v2');
  expect(cache.get(file)).toBeUndefined();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/cache.test.js`
Expected: FAIL — `Cannot find module './cache'`

- [ ] **Step 3: Write `server/cache.js`**

```js
const fs = require('fs');

function statMtime(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch (err) {
    return null;
  }
}

function createFileCache() {
  const store = new Map();

  return {
    get(filePath) {
      const entry = store.get(filePath);
      if (!entry) return undefined;
      const mtime = statMtime(filePath);
      if (mtime === null || mtime !== entry.mtime) return undefined;
      return entry.value;
    },
    set(filePath, value) {
      store.set(filePath, { mtime: statMtime(filePath), value });
    },
  };
}

module.exports = { createFileCache };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/cache.test.js`
Expected: PASS

- [ ] **Step 5: Write the failing test for cached session parsing**

```js
// server/parsers/sessionsCached.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseAllSessionsCached } = require('./sessionsCached');

test('parses sessions from a projects root and caches on second call', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-cached-'));
  const projectDir = path.join(root, '-Users-test-proj');
  fs.mkdirSync(projectDir);
  fs.writeFileSync(
    path.join(projectDir, 'sess-1.jsonl'),
    '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}\n'
  );

  const first = await parseAllSessionsCached(root);
  expect(first).toHaveLength(1);
  expect(first[0].sessionId).toBe('sess-1');

  const second = await parseAllSessionsCached(root);
  expect(second).toHaveLength(1);
  expect(second[0]).toEqual(first[0]);
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx jest server/parsers/sessionsCached.test.js`
Expected: FAIL — `Cannot find module './sessionsCached'`

- [ ] **Step 7: Write `server/parsers/sessionsCached.js`**

```js
const fs = require('fs');
const path = require('path');
const { parseSessionFile } = require('./sessions');
const { createFileCache } = require('../cache');

const cache = createFileCache();

async function parseAllSessionsCached(projectsRoot) {
  if (!fs.existsSync(projectsRoot)) return [];
  const projectFolders = fs
    .readdirSync(projectsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  const sessions = [];
  for (const folder of projectFolders) {
    const folderPath = path.join(projectsRoot, folder);
    const files = fs.readdirSync(folderPath).filter((f) => f.endsWith('.jsonl'));
    for (const file of files) {
      const full = path.join(folderPath, file);
      const cached = cache.get(full);
      if (cached) {
        sessions.push(cached);
        continue;
      }
      try {
        const parsed = await parseSessionFile(full);
        cache.set(full, parsed);
        sessions.push(parsed);
      } catch (err) {
        continue;
      }
    }
  }
  return sessions;
}

module.exports = { parseAllSessionsCached };
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx jest server/parsers/sessionsCached.test.js`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add server/cache.js server/cache.test.js server/parsers/sessionsCached.js server/parsers/sessionsCached.test.js
git commit -m "feat: add mtime-keyed cache and cached session parsing"
```

---

### Task 4: Skill/plugin catalogs (Pokédex data)

**Files:**
- Create: `server/parsers/claudeJson.js`
- Create: `server/parsers/installedPlugins.js`
- Create: `server/parsers/rarity.js`
- Create: `server/parsers/skillCatalog.js`
- Create: `server/parsers/pluginCatalog.js`
- Create: `server/parsers/catalogs.test.js`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `loadClaudeJson(filePath): { skillUsage, pluginUsage, ... }` (empty-object fallbacks on missing/unparseable file)
  - `loadInstalledPlugins(filePath): { plugins: {...} }`
  - `rarityFor(usageCount): 'uncaught'|'common'|'rare'|'epic'|'legendary'`
  - `buildSkillCatalog(claudeHome, installedPlugins, skillUsage): Card[]`
  - `buildPluginCatalog(pluginUsage, installedPlugins): Card[]`
  - `Card = { id, type: 'skill'|'plugin', caught, usageCount, lastUsedAt, rarity }`
  Task 6 (API routes) calls all five functions directly.

- [ ] **Step 1: Write the failing tests**

```js
// server/parsers/catalogs.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadClaudeJson } = require('./claudeJson');
const { loadInstalledPlugins } = require('./installedPlugins');
const { rarityFor } = require('./rarity');
const { buildSkillCatalog } = require('./skillCatalog');
const { buildPluginCatalog } = require('./pluginCatalog');

test('loadClaudeJson falls back to empty object on missing file', () => {
  const data = loadClaudeJson('/nonexistent/path.json');
  expect(data).toEqual({});
});

test('rarityFor buckets usage counts', () => {
  expect(rarityFor(0)).toBe('uncaught');
  expect(rarityFor(1)).toBe('common');
  expect(rarityFor(5)).toBe('rare');
  expect(rarityFor(15)).toBe('epic');
  expect(rarityFor(50)).toBe('legendary');
});

test('buildSkillCatalog marks discovered-but-unused skills as uncaught', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'skills', 'my-skill'), { recursive: true });
  fs.writeFileSync(path.join(home, 'skills', 'my-skill', 'SKILL.md'), '# My Skill');

  const catalog = buildSkillCatalog(home, { plugins: {} }, { 'used-skill': { usageCount: 3, lastUsedAt: 1 } });
  const ids = catalog.map((c) => c.id).sort();
  expect(ids).toEqual(['my-skill', 'used-skill']);

  const mine = catalog.find((c) => c.id === 'my-skill');
  expect(mine.caught).toBe(false);
  expect(mine.rarity).toBe('uncaught');

  const used = catalog.find((c) => c.id === 'used-skill');
  expect(used.caught).toBe(true);
  expect(used.rarity).toBe('rare');
});

test('buildPluginCatalog cross-references pluginUsage by exact key', () => {
  const installed = { plugins: { 'foo@bar': [{ installPath: '/does/not/matter' }] } };
  const catalog = buildPluginCatalog({ 'foo@bar': { usageCount: 4, lastUsedAt: 1 } }, installed);
  expect(catalog).toEqual([
    { id: 'foo@bar', type: 'plugin', caught: true, usageCount: 4, lastUsedAt: 1, rarity: 'rare' },
  ]);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest server/parsers/catalogs.test.js`
Expected: FAIL — modules don't exist yet

- [ ] **Step 3: Write `server/parsers/claudeJson.js`**

```js
const fs = require('fs');

function loadClaudeJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return {};
  }
}

module.exports = { loadClaudeJson };
```

- [ ] **Step 4: Write `server/parsers/installedPlugins.js`**

```js
const fs = require('fs');

function loadInstalledPlugins(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return { plugins: {} };
  }
}

module.exports = { loadInstalledPlugins };
```

- [ ] **Step 5: Write `server/parsers/rarity.js`**

```js
function rarityFor(count) {
  if (count === 0) return 'uncaught';
  if (count < 3) return 'common';
  if (count < 10) return 'rare';
  if (count < 30) return 'epic';
  return 'legendary';
}

module.exports = { rarityFor };
```

- [ ] **Step 6: Write `server/parsers/skillCatalog.js`**

```js
const fs = require('fs');
const path = require('path');
const { rarityFor } = require('./rarity');

function listSkillDirs(skillsRoot) {
  if (!fs.existsSync(skillsRoot)) return [];
  return fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .filter((e) => fs.existsSync(path.join(skillsRoot, e.name, 'SKILL.md')))
    .map((e) => e.name);
}

function discoverSkillIds(claudeHome, installedPlugins) {
  const ids = new Set();
  for (const name of listSkillDirs(path.join(claudeHome, 'skills'))) {
    ids.add(name);
  }
  for (const [pluginKey, entries] of Object.entries(installedPlugins.plugins || {})) {
    const shortName = pluginKey.split('@')[0];
    for (const entry of entries) {
      if (!entry.installPath) continue;
      for (const name of listSkillDirs(path.join(entry.installPath, 'skills'))) {
        ids.add(`${shortName}:${name}`);
      }
    }
  }
  return ids;
}

function buildSkillCatalog(claudeHome, installedPlugins, skillUsage) {
  const discovered = discoverSkillIds(claudeHome, installedPlugins);
  const allIds = new Set([...Object.keys(skillUsage), ...discovered]);

  return Array.from(allIds)
    .map((id) => {
      const usage = skillUsage[id];
      const usageCount = usage ? usage.usageCount : 0;
      return {
        id,
        type: 'skill',
        caught: !!usage,
        usageCount,
        lastUsedAt: usage ? usage.lastUsedAt : null,
        rarity: rarityFor(usageCount),
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount);
}

module.exports = { buildSkillCatalog, discoverSkillIds, listSkillDirs };
```

- [ ] **Step 7: Write `server/parsers/pluginCatalog.js`**

```js
const { rarityFor } = require('./rarity');

function buildPluginCatalog(pluginUsage, installedPlugins) {
  const ids = Object.keys(installedPlugins.plugins || {});

  return ids
    .map((id) => {
      const usage = pluginUsage[id];
      const usageCount = usage ? usage.usageCount : 0;
      return {
        id,
        type: 'plugin',
        caught: usageCount > 0,
        usageCount,
        lastUsedAt: usage ? usage.lastUsedAt : null,
        rarity: rarityFor(usageCount),
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount);
}

module.exports = { buildPluginCatalog };
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `npx jest server/parsers/catalogs.test.js`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add server/parsers/claudeJson.js server/parsers/installedPlugins.js server/parsers/rarity.js server/parsers/skillCatalog.js server/parsers/pluginCatalog.js server/parsers/catalogs.test.js
git commit -m "feat: build skill/plugin catalogs with caught/uncaught rarity tiers"
```

---

### Task 5: Aggregation (summary, XP/level, achievements, projects, wrapped)

**Files:**
- Create: `server/aggregate.js`
- Create: `server/aggregate.test.js`

**Interfaces:**
- Consumes: `Session` shape from Task 2, `skillUsage` shape from Task 4.
- Produces (all pure functions, no I/O):
  - `computeSummary(sessions): { sessions: number, tokens: number }`
  - `filterSince(sessions, days): Session[]`
  - `computeStreak(sessions): number`
  - `mascotState(sessions): 'energized'|'content'|'sleepy'|'dormant'`
  - `xpFor(sessions, distinctSkillsUsed): number`
  - `levelFor(xp): number`
  - `xpForLevel(level): number`
  - `computeProjects(sessions): { projectDir, sessionCount, tokens, lastActiveAt, status }[]`
  - `computeAchievements({ sessions, distinctSkillsUsed, distinctProjects }): { id, name, description, unlocked }[]`
  - `computeWrapped(sessions, skillUsage): { totalSessions, totalTokens, topSkill, topProject, longestSession, busiestDay }`
  Task 6 (API routes) calls all of these.

- [ ] **Step 1: Write the failing tests**

```js
// server/aggregate.test.js
const {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
} = require('./aggregate');

function session(overrides) {
  return {
    sessionId: 's', projectDir: '/proj', filePath: 'x', messageCount: 1,
    startTime: null, endTime: null, durationMs: 0,
    tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 },
    ...overrides,
  };
}

test('computeSummary sums sessions and total tokens', () => {
  const sessions = [
    session({ tokens: { input: 10, output: 10, cacheCreation: 0, cacheRead: 0 } }),
    session({ tokens: { input: 5, output: 5, cacheCreation: 5, cacheRead: 5 } }),
  ];
  expect(computeSummary(sessions)).toEqual({ sessions: 2, tokens: 40 });
});

test('xpFor and levelFor produce increasing thresholds', () => {
  expect(xpForLevel(1)).toBe(0);
  expect(xpForLevel(2)).toBe(100);
  expect(levelFor(0)).toBe(1);
  expect(levelFor(150)).toBe(2);
  expect(xpFor([session({}), session({})], 3)).toBe(2 * 10 + 3 * 50);
});

test('computeProjects groups by projectDir and derives status', () => {
  const recent = new Date().toISOString();
  const sessions = [
    session({ projectDir: '/a', endTime: recent, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
    session({ projectDir: '/a', endTime: recent, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  const projects = computeProjects(sessions);
  expect(projects).toHaveLength(1);
  expect(projects[0]).toMatchObject({ projectDir: '/a', sessionCount: 2, tokens: 4, status: 'active' });
});

test('computeAchievements unlocks based on thresholds', () => {
  const nightSession = session({ startTime: '2026-01-01T03:00:00.000Z' });
  const longSession = session({ durationMs: 5 * 60 * 60 * 1000 });
  const result = computeAchievements({
    sessions: [nightSession, longSession],
    distinctSkillsUsed: 12,
    distinctProjects: 4,
  });
  const byId = Object.fromEntries(result.map((a) => [a.id, a.unlocked]));
  expect(byId).toEqual({
    skill_collector: true,
    night_owl: true,
    polyglot: true,
    marathoner: true,
  });
});

test('computeWrapped picks top skill, longest session, busiest day', () => {
  const sessions = [
    session({ projectDir: '/a', endTime: '2026-07-01T10:00:00.000Z', durationMs: 1000, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
    session({ projectDir: '/a', endTime: '2026-07-01T12:00:00.000Z', durationMs: 5000, tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  const skillUsage = { 'skill-a': { usageCount: 9 }, 'skill-b': { usageCount: 2 } };
  const wrapped = computeWrapped(sessions, skillUsage);
  expect(wrapped.totalSessions).toBe(2);
  expect(wrapped.topSkill).toEqual({ name: 'skill-a', count: 9 });
  expect(wrapped.longestSession.durationMs).toBe(5000);
  expect(wrapped.busiestDay).toEqual({ date: '2026-07-01', count: 2 });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest server/aggregate.test.js`
Expected: FAIL — `Cannot find module './aggregate'`

- [ ] **Step 3: Write `server/aggregate.js`**

```js
function tokenTotal(session) {
  const t = session.tokens;
  return t.input + t.output + t.cacheCreation + t.cacheRead;
}

function computeSummary(sessions) {
  return sessions.reduce(
    (acc, s) => ({ sessions: acc.sessions + 1, tokens: acc.tokens + tokenTotal(s) }),
    { sessions: 0, tokens: 0 }
  );
}

function filterSince(sessions, days) {
  const cutoff = Date.now() - days * 86400000;
  return sessions.filter((s) => s.endTime && new Date(s.endTime).getTime() >= cutoff);
}

function computeStreak(sessions) {
  const activeDays = new Set(sessions.filter((s) => s.endTime).map((s) => s.endTime.slice(0, 10)));
  let streak = 0;
  const cursor = new Date();
  if (!activeDays.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function mascotState(sessions) {
  const lastActive = sessions.reduce((max, s) => (s.endTime && s.endTime > max ? s.endTime : max), '');
  if (!lastActive) return 'dormant';
  const daysSince = (Date.now() - new Date(lastActive).getTime()) / 86400000;
  if (daysSince <= 1) return 'energized';
  if (daysSince <= 3) return 'content';
  if (daysSince <= 7) return 'sleepy';
  return 'dormant';
}

function xpFor(sessions, distinctSkillsUsed) {
  const totalTokens = sessions.reduce((sum, s) => sum + tokenTotal(s), 0);
  return sessions.length * 10 + distinctSkillsUsed * 50 + Math.floor(totalTokens / 1000);
}

function xpForLevel(level) {
  return (level - 1) * (level - 1) * 100;
}

function levelFor(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  return level;
}

function computeProjects(sessions) {
  const byProject = new Map();
  for (const s of sessions) {
    if (!byProject.has(s.projectDir)) {
      byProject.set(s.projectDir, { projectDir: s.projectDir, sessionCount: 0, tokens: 0, lastActiveAt: null });
    }
    const p = byProject.get(s.projectDir);
    p.sessionCount += 1;
    p.tokens += tokenTotal(s);
    if (s.endTime && (!p.lastActiveAt || s.endTime > p.lastActiveAt)) p.lastActiveAt = s.endTime;
  }

  const now = Date.now();
  return Array.from(byProject.values())
    .map((p) => {
      const daysSince = p.lastActiveAt ? (now - new Date(p.lastActiveAt).getTime()) / 86400000 : Infinity;
      const status = daysSince <= 7 ? 'active' : daysSince <= 30 ? 'dormant' : 'archived';
      return { ...p, status };
    })
    .sort((a, b) => b.sessionCount - a.sessionCount);
}

function computeAchievements({ sessions, distinctSkillsUsed, distinctProjects }) {
  const hasNightOwlSession = sessions.some((s) => s.startTime && new Date(s.startTime).getUTCHours() < 5);
  const hasMarathon = sessions.some((s) => s.durationMs >= 4 * 60 * 60 * 1000);

  return [
    { id: 'skill_collector', name: 'Skill Collector', description: 'Used 10+ distinct skills', unlocked: distinctSkillsUsed >= 10 },
    { id: 'night_owl', name: 'Night Owl', description: 'Started a session before 5am', unlocked: hasNightOwlSession },
    { id: 'polyglot', name: 'Polyglot', description: 'Active in 3+ project directories', unlocked: distinctProjects >= 3 },
    { id: 'marathoner', name: 'Marathoner', description: 'A single session over 4 hours', unlocked: hasMarathon },
  ];
}

function computeWrapped(sessions, skillUsage) {
  const totalTokens = sessions.reduce((sum, s) => sum + tokenTotal(s), 0);
  const topSkillEntry = Object.entries(skillUsage).sort((a, b) => b[1].usageCount - a[1].usageCount)[0];
  const topProject = computeProjects(sessions)[0] || null;
  const longestSession = sessions.reduce((max, s) => (s.durationMs > (max ? max.durationMs : -1) ? s : max), null);

  const byDay = new Map();
  for (const s of sessions) {
    if (!s.endTime) continue;
    const day = s.endTime.slice(0, 10);
    byDay.set(day, (byDay.get(day) || 0) + 1);
  }
  let busiestDay = null;
  for (const [date, count] of byDay.entries()) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
  }

  return {
    totalSessions: sessions.length,
    totalTokens,
    topSkill: topSkillEntry ? { name: topSkillEntry[0], count: topSkillEntry[1].usageCount } : null,
    topProject,
    longestSession,
    busiestDay,
  };
}

module.exports = {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/aggregate.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/aggregate.js server/aggregate.test.js
git commit -m "feat: add aggregation logic for summary, XP/level, achievements, wrapped stats"
```

---

### Task 6: API routes

**Files:**
- Create: `server/routes/api.js`
- Create: `server/routes/api.test.js`
- Modify: `server/index.js` — mount the router

**Interfaces:**
- Consumes: everything from Tasks 2–5 (`parseAllSessionsCached`, `loadClaudeJson`, `loadInstalledPlugins`, `buildSkillCatalog`, `buildPluginCatalog`, all of `aggregate.js`), plus `CLAUDE_HOME`, `CLAUDE_PROJECTS`, `CLAUDE_JSON_PATH`, `INSTALLED_PLUGINS_PATH` from Task 1.
- Produces: an Express `router` mounted at `/api`, exposing `GET /api/summary`, `GET /api/projects`, `GET /api/skills`, `GET /api/timeline?range=all|month`. Task 7's frontend `api.js` calls these four endpoints by exact path/shape.

- [ ] **Step 1: Write the failing tests using fixture data**

```js
// server/routes/api.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');

let app;
let claudeHome;

beforeAll(() => {
  claudeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  const projectDir = path.join(claudeHome, 'projects', '-Users-test-proj');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, 'sess-1.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-1","cwd":"/Users/test/proj"}',
      '{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-1","cwd":"/Users/test/proj","message":{"usage":{"input_tokens":10,"output_tokens":10,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}}',
    ].join('\n')
  );

  fs.writeFileSync(
    path.join(claudeHome, '..', 'claude.json'),
    JSON.stringify({ skillUsage: { 'my-skill': { usageCount: 2, lastUsedAt: 1 } }, pluginUsage: {} })
  );

  fs.mkdirSync(path.join(claudeHome, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(claudeHome, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = claudeHome;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(claudeHome, '..', 'claude.json');

  jest.resetModules();
  app = require('../index');
});

afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
});

const request = require('supertest');

test('GET /api/summary returns totals, level, and mascot state', async () => {
  const res = await request(app).get('/api/summary');
  expect(res.status).toBe(200);
  expect(res.body.sessions).toBe(1);
  expect(res.body.tokens).toBe(20);
  expect(res.body).toHaveProperty('level');
  expect(res.body).toHaveProperty('mascotState');
});

test('GET /api/projects returns per-project aggregates', async () => {
  const res = await request(app).get('/api/projects');
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(1);
  expect(res.body[0].projectDir).toBe('/Users/test/proj');
});

test('GET /api/skills returns skill and plugin catalogs', async () => {
  const res = await request(app).get('/api/skills');
  expect(res.status).toBe(200);
  expect(res.body.skills.find((s) => s.id === 'my-skill')).toBeTruthy();
});

test('GET /api/timeline returns wrapped stats and achievements', async () => {
  const res = await request(app).get('/api/timeline?range=all');
  expect(res.status).toBe(200);
  expect(res.body.wrapped.totalSessions).toBe(1);
  expect(Array.isArray(res.body.achievements)).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest server/routes/api.test.js`
Expected: FAIL — 404s, since `/api/summary` etc. don't exist yet

- [ ] **Step 3: Write `server/routes/api.js`**

```js
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { loadClaudeJson } = require('../parsers/claudeJson');
const { loadInstalledPlugins } = require('../parsers/installedPlugins');
const { buildSkillCatalog } = require('../parsers/skillCatalog');
const { buildPluginCatalog } = require('../parsers/pluginCatalog');
const {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
} = require('../aggregate');
const { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH, INSTALLED_PLUGINS_PATH } = require('../lib/paths');

const router = express.Router();

function filterByRange(sessions, range) {
  if (range !== 'month') return sessions;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  return sessions.filter((s) => s.startTime && s.startTime >= monthStart);
}

router.get('/summary', async (req, res) => {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const skillUsage = claudeJson.skillUsage || {};
  const distinctSkillsUsed = Object.keys(skillUsage).length;
  const xp = xpFor(sessions, distinctSkillsUsed);
  const level = levelFor(xp);

  res.json({
    ...computeSummary(sessions),
    mascotState: mascotState(sessions),
    streak: computeStreak(sessions),
    level,
    xp,
    xpForNextLevel: xpForLevel(level + 1),
    distinctSkillsUsed,
    todayStats: computeSummary(filterSince(sessions, 1)),
    weekStats: computeSummary(filterSince(sessions, 7)),
  });
});

router.get('/projects', async (req, res) => {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  res.json(computeProjects(sessions));
});

router.get('/skills', async (req, res) => {
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const installedPlugins = loadInstalledPlugins(INSTALLED_PLUGINS_PATH);
  res.json({
    skills: buildSkillCatalog(CLAUDE_HOME, installedPlugins, claudeJson.skillUsage || {}),
    plugins: buildPluginCatalog(claudeJson.pluginUsage || {}, installedPlugins),
  });
});

router.get('/timeline', async (req, res) => {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const range = req.query.range === 'month' ? 'month' : 'all';
  const filtered = filterByRange(sessions, range);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const distinctSkillsUsed = Object.keys(claudeJson.skillUsage || {}).length;
  const distinctProjects = new Set(filtered.map((s) => s.projectDir)).size;

  res.json({
    wrapped: computeWrapped(filtered, claudeJson.skillUsage || {}),
    achievements: computeAchievements({ sessions: filtered, distinctSkillsUsed, distinctProjects }),
  });
});

module.exports = router;
```

- [ ] **Step 4: Mount the router in `server/index.js`**

```js
// server/index.js — add near the top, after `const express = require('express');`
const apiRouter = require('./routes/api');
```

```js
// server/index.js — replace the existing `app.get('/api/health', ...)` block with:
app.use('/api', apiRouter);
app.get('/api/health', (req, res) => res.json({ ok: true }));
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx jest`
Expected: PASS (all suites from Tasks 1–6)

- [ ] **Step 6: Commit**

```bash
git add server/routes/ server/index.js
git commit -m "feat: wire up /api/summary, /api/projects, /api/skills, /api/timeline"
```

---

### Task 7: Frontend scaffolding

**Files:**
- Create: `frontend/` (via Vite)
- Create: `frontend/vite.config.js`
- Create: `frontend/tailwind.config.js`
- Create: `frontend/postcss.config.js`
- Create: `frontend/src/index.css`
- Create: `frontend/src/api.js`
- Create: `frontend/src/App.jsx`
- Create: `frontend/src/App.test.jsx`
- Create: `frontend/vitest.setup.js`
- Modify: `package.json` — add `dev`/`dev:server`/`dev:frontend`/`build:frontend`/`start` scripts

**Interfaces:**
- Consumes: nothing yet (screens are stubbed placeholders wired in Tasks 8–11).
- Produces: `frontend/src/api.js` exports `fetchSummary()`, `fetchProjects()`, `fetchSkills()`, `fetchTimeline(range)` — each `async () => parsed JSON body` matching the shapes from Task 6's routes. Tasks 8–11 import these.

- [ ] **Step 1: Scaffold Vite + React, install Tailwind/Framer Motion/Vitest**

```bash
cd ~/ClaudeDashboard
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install framer-motion
npm install -D tailwindcss postcss autoprefixer vitest @testing-library/react @testing-library/jest-dom jsdom
npx tailwindcss init -p
cd ..
```

- [ ] **Step 2: Configure Tailwind**

```js
// frontend/tailwind.config.js
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {} },
  plugins: [],
};
```

```js
// frontend/postcss.config.js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

```css
/* frontend/src/index.css — replace entire file contents */
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 3: Configure the dev proxy and Vitest**

```js
// frontend/vite.config.js — replace entire file contents
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4173',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './vitest.setup.js',
    globals: true,
  },
});
```

```js
// frontend/vitest.setup.js
import '@testing-library/jest-dom';
```

- [ ] **Step 4: Write `frontend/src/api.js`**

```js
const BASE = '/api';

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed: ${url}`);
  return res.json();
}

export function fetchSummary() {
  return getJson(`${BASE}/summary`);
}

export function fetchProjects() {
  return getJson(`${BASE}/projects`);
}

export function fetchSkills() {
  return getJson(`${BASE}/skills`);
}

export function fetchTimeline(range = 'all') {
  return getJson(`${BASE}/timeline?range=${range}`);
}
```

- [ ] **Step 5: Write the failing smoke test for `App`**

```jsx
// frontend/src/App.test.jsx
import { render, screen } from '@testing-library/react';
import { test, expect, vi, beforeEach } from 'vitest';
import App from './App';

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
  );
});

test('renders nav with all four screen labels', () => {
  render(<App />);
  expect(screen.getByText('Home')).toBeInTheDocument();
  expect(screen.getByText('Wrapped')).toBeInTheDocument();
  expect(screen.getByText('Character')).toBeInTheDocument();
  expect(screen.getByText('Collection')).toBeInTheDocument();
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `cd frontend && npx vitest run`
Expected: FAIL — `App` doesn't render those labels yet (default Vite template content)

- [ ] **Step 7: Write placeholder screens and `App.jsx`**

```jsx
// frontend/src/screens/Home.jsx
export default function Home() {
  return <p>Home screen — built in Task 8</p>;
}
```

```jsx
// frontend/src/screens/Wrapped.jsx
export default function Wrapped() {
  return <p>Wrapped screen — built in Task 9</p>;
}
```

```jsx
// frontend/src/screens/Character.jsx
export default function Character() {
  return <p>Character screen — built in Task 10</p>;
}
```

```jsx
// frontend/src/screens/Collection.jsx
export default function Collection() {
  return <p>Collection screen — built in Task 11</p>;
}
```

```jsx
// frontend/src/App.jsx — replace entire file contents
import { useState } from 'react';
import './index.css';
import Home from './screens/Home';
import Wrapped from './screens/Wrapped';
import Character from './screens/Character';
import Collection from './screens/Collection';

const SCREENS = {
  home: { label: 'Home', component: Home },
  wrapped: { label: 'Wrapped', component: Wrapped },
  character: { label: 'Character', component: Character },
  collection: { label: 'Collection', component: Collection },
};

export default function App() {
  const [active, setActive] = useState('home');
  const ActiveScreen = SCREENS[active].component;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="flex gap-2 p-4 border-b border-slate-800">
        {Object.entries(SCREENS).map(([key, { label }]) => (
          <button
            key={key}
            onClick={() => setActive(key)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition ${
              active === key ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
      <main className="p-6">
        <ActiveScreen />
      </main>
    </div>
  );
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `cd frontend && npx vitest run`
Expected: PASS

- [ ] **Step 9: Wire root dev/build scripts**

```json
// package.json — merge into "scripts"
{
  "scripts": {
    "dev:server": "node server/index.js",
    "dev:frontend": "npm --prefix frontend run dev",
    "dev": "concurrently \"npm:dev:server\" \"npm:dev:frontend\"",
    "build:frontend": "npm --prefix frontend run build",
    "start": "npm run build:frontend && node server/index.js",
    "test": "jest"
  }
}
```

- [ ] **Step 10: Commit**

```bash
git add frontend package.json
git commit -m "chore: scaffold React/Vite/Tailwind frontend with nav shell and API client"
```

---

### Task 8: Home (Companion) screen

**Files:**
- Modify: `frontend/src/screens/Home.jsx`
- Create: `frontend/src/screens/Home.test.jsx`

**Interfaces:**
- Consumes: `fetchSummary()` from Task 7 (`frontend/src/api.js`), which resolves to the `/api/summary` shape from Task 6: `{ sessions, tokens, mascotState, streak, level, xp, xpForNextLevel, distinctSkillsUsed, todayStats: {sessions, tokens}, weekStats: {sessions, tokens} }`.
- Produces: default export `Home` component. No other task depends on its internals.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/screens/Home.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Home from './Home';

test('renders mascot state and today/week stats once loaded', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          mascotState: 'energized',
          streak: 3,
          level: 5,
          todayStats: { sessions: 2, tokens: 100 },
          weekStats: { sessions: 8, tokens: 900 },
        }),
    })
  );

  render(<Home />);
  await waitFor(() => expect(screen.getByText('energized')).toBeInTheDocument());
  expect(screen.getByText('3 days')).toBeInTheDocument();
  expect(screen.getByText('5')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Home.test.jsx`
Expected: FAIL — placeholder text doesn't match

- [ ] **Step 3: Write `frontend/src/screens/Home.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchSummary } from '../api';

const MASCOT_EMOJI = {
  energized: '🤩',
  content: '🙂',
  sleepy: '😴',
  dormant: '👻',
};

export default function Home() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    fetchSummary().then(setSummary).catch(() => setSummary(null));
  }, []);

  if (!summary) return <p>Loading your Claude companion...</p>;

  return (
    <div className="flex flex-col items-center gap-6">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-8xl"
      >
        {MASCOT_EMOJI[summary.mascotState] || '🙂'}
      </motion.div>
      <p className="text-lg capitalize">{summary.mascotState}</p>
      <div className="grid grid-cols-2 gap-4 text-center">
        <Stat label="Streak" value={`${summary.streak} days`} />
        <Stat label="Level" value={summary.level} />
        <Stat label="Sessions today" value={summary.todayStats.sessions} />
        <Stat label="Sessions this week" value={summary.weekStats.sessions} />
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-slate-900 rounded-xl px-6 py-4">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-slate-400 uppercase">{label}</div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/screens/Home.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Home.jsx frontend/src/screens/Home.test.jsx
git commit -m "feat: build Home companion screen with reactive mascot"
```

---

### Task 9: Wrapped (Recap) screen

**Files:**
- Modify: `frontend/src/screens/Wrapped.jsx`
- Create: `frontend/src/screens/Wrapped.test.jsx`

**Interfaces:**
- Consumes: `fetchTimeline(range)` from Task 7, resolving to `/api/timeline` shape from Task 6: `{ wrapped: { totalSessions, totalTokens, topSkill, topProject, longestSession, busiestDay }, achievements }`.
- Produces: default export `Wrapped` component.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/screens/Wrapped.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Wrapped from './Wrapped';

test('renders the first recap card with total sessions', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          wrapped: {
            totalSessions: 42,
            totalTokens: 123456,
            topSkill: { name: 'systematic-debugging', count: 7 },
            topProject: { projectDir: '/Users/me/proj' },
            longestSession: null,
            busiestDay: { date: '2026-07-01', count: 5 },
          },
          achievements: [],
        }),
    })
  );

  render(<Wrapped />);
  await waitFor(() => expect(screen.getByText('42')).toBeInTheDocument());
  expect(screen.getByText('Total sessions')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Wrapped.test.jsx`
Expected: FAIL

- [ ] **Step 3: Write `frontend/src/screens/Wrapped.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchTimeline } from '../api';

export default function Wrapped() {
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    fetchTimeline(range).then(setData).catch(() => setData(null));
  }, [range]);

  if (!data) return <p>Loading your recap...</p>;

  const cards = buildCards(data.wrapped);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex gap-2">
        {['all', 'month'].map((r) => (
          <button
            key={r}
            onClick={() => {
              setRange(r);
              setIndex(0);
            }}
            className={`px-3 py-1 rounded-full text-sm ${range === r ? 'bg-indigo-500' : 'bg-slate-800'}`}
          >
            {r === 'all' ? 'All time' : 'This month'}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ x: 80, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -80, opacity: 0 }}
          className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-2xl p-10 w-80 text-center"
        >
          <div className="text-sm uppercase tracking-wide opacity-80">{cards[index].label}</div>
          <div className="text-4xl font-bold mt-2">{cards[index].value}</div>
        </motion.div>
      </AnimatePresence>
      <div className="flex gap-3">
        <button
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
          className="px-3 py-1 bg-slate-800 rounded-full disabled:opacity-30"
        >
          Prev
        </button>
        <button
          disabled={index === cards.length - 1}
          onClick={() => setIndex(index + 1)}
          className="px-3 py-1 bg-slate-800 rounded-full disabled:opacity-30"
        >
          Next
        </button>
      </div>
    </div>
  );
}

function buildCards(wrapped) {
  return [
    { label: 'Total sessions', value: wrapped.totalSessions },
    { label: 'Total tokens', value: wrapped.totalTokens.toLocaleString() },
    { label: 'Top skill', value: wrapped.topSkill ? wrapped.topSkill.name : 'None yet' },
    { label: 'Top project', value: wrapped.topProject ? wrapped.topProject.projectDir : 'None yet' },
    { label: 'Busiest day', value: wrapped.busiestDay ? wrapped.busiestDay.date : 'None yet' },
  ];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/screens/Wrapped.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Wrapped.jsx frontend/src/screens/Wrapped.test.jsx
git commit -m "feat: build Wrapped recap carousel screen"
```

---

### Task 10: Character (RPG sheet) screen

**Files:**
- Modify: `frontend/src/screens/Character.jsx`
- Create: `frontend/src/screens/Character.test.jsx`

**Interfaces:**
- Consumes: `fetchSummary()`, `fetchProjects()`, `fetchTimeline('all')` from Task 7.
- Produces: default export `Character` component.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/screens/Character.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Character from './Character';

test('renders level, XP progress, achievements, and quest log', async () => {
  global.fetch = vi.fn((url) => {
    if (url.includes('/api/summary')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ level: 4, xp: 350, xpForNextLevel: 900 }),
      });
    }
    if (url.includes('/api/projects')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([{ projectDir: '/a', status: 'active', sessionCount: 5 }]),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          achievements: [{ id: 'skill_collector', name: 'Skill Collector', description: 'x', unlocked: true }],
        }),
    });
  });

  render(<Character />);
  await waitFor(() => expect(screen.getByText('Level 4')).toBeInTheDocument());
  expect(screen.getByText('Skill Collector')).toBeInTheDocument();
  expect(screen.getByText('/a')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Character.test.jsx`
Expected: FAIL

- [ ] **Step 3: Write `frontend/src/screens/Character.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { fetchSummary, fetchProjects, fetchTimeline } from '../api';

export default function Character() {
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [achievements, setAchievements] = useState([]);

  useEffect(() => {
    fetchSummary().then(setSummary).catch(() => setSummary(null));
    fetchProjects().then(setProjects).catch(() => setProjects([]));
    fetchTimeline('all')
      .then((d) => setAchievements(d.achievements))
      .catch(() => setAchievements([]));
  }, []);

  if (!summary) return <p>Loading character sheet...</p>;

  const progress = Math.min(100, Math.round((summary.xp / summary.xpForNextLevel) * 100));

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      <div>
        <div className="flex justify-between text-sm mb-1">
          <span>Level {summary.level}</span>
          <span>
            {summary.xp} / {summary.xpForNextLevel} XP
          </span>
        </div>
        <div className="w-full bg-slate-800 rounded-full h-4 overflow-hidden">
          <div className="bg-indigo-500 h-4" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-2">Achievements</h2>
        <div className="grid grid-cols-2 gap-3">
          {achievements.map((a) => (
            <div key={a.id} className={`rounded-xl p-3 ${a.unlocked ? 'bg-amber-600' : 'bg-slate-900 opacity-50'}`}>
              <div className="font-medium">{a.name}</div>
              <div className="text-xs">{a.description}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-2">Quest Log</h2>
        <ul className="flex flex-col gap-2">
          {projects.map((p) => (
            <li key={p.projectDir} className="bg-slate-900 rounded-lg px-4 py-2 flex justify-between">
              <span>{p.projectDir}</span>
              <span className="text-xs uppercase text-slate-400">
                {p.status} · {p.sessionCount} sessions
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/screens/Character.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Character.jsx frontend/src/screens/Character.test.jsx
git commit -m "feat: build Character RPG sheet screen"
```

---

### Task 11: Collection (Pokédex) screen

**Files:**
- Modify: `frontend/src/screens/Collection.jsx`
- Create: `frontend/src/screens/Collection.test.jsx`

**Interfaces:**
- Consumes: `fetchSkills()` from Task 7, resolving to `/api/skills` shape from Task 6: `{ skills: Card[], plugins: Card[] }`.
- Produces: default export `Collection` component.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/screens/Collection.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Collection from './Collection';

test('renders caught and uncaught cards', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          skills: [
            { id: 'used-skill', type: 'skill', caught: true, usageCount: 5, lastUsedAt: 1, rarity: 'rare' },
            { id: 'unused-skill', type: 'skill', caught: false, usageCount: 0, lastUsedAt: null, rarity: 'uncaught' },
          ],
          plugins: [],
        }),
    })
  );

  render(<Collection />);
  await waitFor(() => expect(screen.getByText('used-skill')).toBeInTheDocument());
  expect(screen.getByText('5× used')).toBeInTheDocument();
  expect(screen.getByText('Not yet caught')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Collection.test.jsx`
Expected: FAIL

- [ ] **Step 3: Write `frontend/src/screens/Collection.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { fetchSkills } from '../api';

const RARITY_COLOR = {
  uncaught: 'bg-slate-900 opacity-40',
  common: 'bg-slate-700',
  rare: 'bg-emerald-700',
  epic: 'bg-purple-700',
  legendary: 'bg-amber-500',
};

export default function Collection() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetchSkills().then(setData).catch(() => setData(null));
  }, []);

  if (!data) return <p>Loading your collection...</p>;

  const cards = [...data.skills, ...data.plugins];

  return (
    <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
      {cards.map((c) => (
        <div key={`${c.type}-${c.id}`} className={`rounded-xl p-4 ${RARITY_COLOR[c.rarity]}`}>
          <div className="text-xs uppercase text-slate-300">{c.type}</div>
          <div className="font-semibold break-words">{c.id}</div>
          <div className="text-xs mt-2">{c.caught ? `${c.usageCount}× used` : 'Not yet caught'}</div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/screens/Collection.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Collection.jsx frontend/src/screens/Collection.test.jsx
git commit -m "feat: build Collection Pokedex screen for skills and plugins"
```

---

### Task 12: Full-stack wiring and manual verification

**Files:**
- No new files — this task verifies Tasks 1–11 work together against the real `~/.claude` data.

**Interfaces:**
- Consumes: everything.
- Produces: nothing new; this is the acceptance gate for the whole plan.

- [ ] **Step 1: Run the full backend test suite**

Run: `npx jest`
Expected: PASS (all suites)

- [ ] **Step 2: Run the full frontend test suite**

Run: `cd frontend && npx vitest run`
Expected: PASS (all suites)

- [ ] **Step 3: Start both dev servers against real data**

```bash
cd ~/ClaudeDashboard
npm run dev
```

Expected: backend logs `Claude Dashboard running at http://localhost:4173`, Vite logs a local URL (typically `http://localhost:5173`).

- [ ] **Step 4: Open the app in a browser and click through all four screens**

Open `http://localhost:5173`. Confirm:
- Home shows a mascot state and non-crashing stats (even if all zero on a fresh cache).
- Wrapped's carousel advances through cards with Prev/Next.
- Character shows a level, XP bar, achievement grid, and quest log populated from real project directories.
- Collection shows a grid of skill/plugin cards, with at least the plugins from `~/.claude/plugins/installed_plugins.json` visible.

If any screen crashes or shows nothing, treat it as a bug against the relevant task above — do not patch around it in this task.

- [ ] **Step 5: Commit the verified state**

```bash
cd ~/ClaudeDashboard
git add -A
git status
git commit -m "chore: verify full-stack dashboard against real Claude Code data" --allow-empty
```
