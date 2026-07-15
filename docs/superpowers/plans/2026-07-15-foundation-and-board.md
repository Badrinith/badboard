# Foundation + Board (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the shared v2 foundation (app-owned state dir, config with feature toggles, sandboxed write endpoints, reusable motion primitives) and the first new screen — an agile Kanban **Board** of pending work extracted from memory files, saved plans, and project `.md` checklists.

**Architecture:** Extend the existing Express backend with a state layer that writes only to `~/.claude-dashboard/`, a bounded read-only `.md` scanner, and pending-item parsers feeding a board-assembly step. The React frontend gains reusable Framer Motion primitives and a drag-and-drop Board screen. Everything else in `~/.claude` stays read-only.

**Tech Stack:** Node.js, Express 5, Jest + Supertest (backend), React 19 (Vite), Tailwind CSS v4, Framer Motion, Vitest + @testing-library/react (frontend).

## Global Constraints

- Plain JavaScript only — no TypeScript.
- Server binds to `localhost`; no outbound network calls.
- **Read-only** over `~/.claude` and all project repos — never write/delete/modify there.
- The ONLY writable location is `~/.claude-dashboard/` (override `DASHBOARD_STATE_OVERRIDE`). Every write must validate its resolved path is inside that dir.
- Roots resolve from `os.homedir()`; overridable via `CLAUDE_HOME_OVERRIDE` / `CLAUDE_JSON_OVERRIDE` / `DASHBOARD_STATE_OVERRIDE` so tests use fixtures.
- Malformed/partial files are skipped, never fatal. Corrupt JSON state files fall back to defaults.
- Backend port `4173`; Vite dev proxies `/api` → `4173`.
- Feature toggles in `config.json` default **on**; a disabled feature hides its nav entry and its route short-circuits.

---

### Task 1: State paths

**Files:**
- Create: `server/lib/statePaths.js`
- Test: `server/lib/statePaths.test.js`

**Interfaces:**
- Produces: `STATE_DIR` (string), `stateFile(name): string` (joins name onto STATE_DIR), `isInsideStateDir(absPath): boolean`. Later tasks import these for every write.

- [ ] **Step 1: Write the failing test**

```js
// server/lib/statePaths.test.js
const path = require('path');

test('stateFile joins onto STATE_DIR and isInsideStateDir guards escapes', () => {
  process.env.DASHBOARD_STATE_OVERRIDE = '/tmp/dash-state';
  jest.resetModules();
  const { STATE_DIR, stateFile, isInsideStateDir } = require('./statePaths');

  expect(STATE_DIR).toBe('/tmp/dash-state');
  expect(stateFile('board.json')).toBe(path.join('/tmp/dash-state', 'board.json'));
  expect(isInsideStateDir(path.join('/tmp/dash-state', 'board.json'))).toBe(true);
  expect(isInsideStateDir('/tmp/dash-state/../evil.json')).toBe(false);
  expect(isInsideStateDir('/etc/passwd')).toBe(false);

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/lib/statePaths.test.js`
Expected: FAIL — `Cannot find module './statePaths'`

- [ ] **Step 3: Write `server/lib/statePaths.js`**

```js
const os = require('os');
const path = require('path');

const STATE_DIR = process.env.DASHBOARD_STATE_OVERRIDE || path.join(os.homedir(), '.claude-dashboard');

function stateFile(name) {
  return path.join(STATE_DIR, name);
}

function isInsideStateDir(absPath) {
  const resolved = path.resolve(absPath);
  const root = path.resolve(STATE_DIR);
  return resolved === root || resolved.startsWith(root + path.sep);
}

module.exports = { STATE_DIR, stateFile, isInsideStateDir };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/lib/statePaths.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/lib/statePaths.js server/lib/statePaths.test.js
git commit -m "feat: add app-owned state dir path helpers with escape guard"
```

---

### Task 2: State store (sandboxed JSON read/write)

**Files:**
- Create: `server/state/store.js`
- Test: `server/state/store.test.js`

**Interfaces:**
- Consumes: `stateFile`, `isInsideStateDir` from Task 1.
- Produces: `readState(name, fallback): object` (returns `fallback` on missing/corrupt), `writeState(name, value): void` (creates STATE_DIR if absent; throws if the resolved path escapes the state dir). Tasks 3, 6, 9 use these.

- [ ] **Step 1: Write the failing test**

```js
// server/state/store.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');

test('writeState persists JSON and readState round-trips; corrupt falls back', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-store-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
  const { readState, writeState } = require('./store');

  expect(readState('board.json', { columns: {} })).toEqual({ columns: {} });
  writeState('board.json', { columns: { a: 'done' } });
  expect(readState('board.json', {})).toEqual({ columns: { a: 'done' } });

  fs.writeFileSync(path.join(dir, 'board.json'), 'not json{');
  expect(readState('board.json', { safe: true })).toEqual({ safe: true });

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('writeState rejects a name that escapes the state dir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-store-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
  const { writeState } = require('./store');

  expect(() => writeState('../evil.json', { x: 1 })).toThrow();

  delete process.env.DASHBOARD_STATE_OVERRIDE;
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/state/store.test.js`
Expected: FAIL — `Cannot find module './store'`

- [ ] **Step 3: Write `server/state/store.js`**

```js
const fs = require('fs');
const path = require('path');
const { STATE_DIR, stateFile, isInsideStateDir } = require('../lib/statePaths');

function readState(name, fallback) {
  try {
    const raw = fs.readFileSync(stateFile(name), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

function writeState(name, value) {
  const target = stateFile(name);
  if (!isInsideStateDir(target)) {
    throw new Error(`Refusing to write outside state dir: ${name}`);
  }
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(target, JSON.stringify(value, null, 2));
}

module.exports = { readState, writeState };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/state/store.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/state/store.js server/state/store.test.js
git commit -m "feat: add sandboxed JSON state store with corrupt-file fallback"
```

---

### Task 3: Config with feature-toggle defaults

**Files:**
- Create: `server/state/config.js`
- Test: `server/state/config.test.js`

**Interfaces:**
- Consumes: `readState`, `writeState` from Task 2.
- Produces: `DEFAULT_CONFIG` (object), `loadConfig(): object` (deep-merges saved over defaults so new keys always appear), `saveConfig(patch): object` (merges patch, persists, returns merged), `isFeatureEnabled(key): boolean`. Task 7 (config route), Task 10 (board route) and the frontend consume these.

- [ ] **Step 1: Write the failing test**

```js
// server/state/config.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');

beforeEach(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-cfg-'));
  process.env.DASHBOARD_STATE_OVERRIDE = dir;
  jest.resetModules();
});
afterEach(() => { delete process.env.DASHBOARD_STATE_OVERRIDE; });

test('loadConfig returns defaults with all features on', () => {
  const { loadConfig } = require('./config');
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(true);
  expect(cfg.motion).toBe('full');
});

test('saveConfig merges a patch and persists it', () => {
  const { saveConfig, loadConfig } = require('./config');
  saveConfig({ features: { board: false }, motion: 'off' });
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(false);
  expect(cfg.features.insights).toBe(true); // untouched default preserved
  expect(cfg.motion).toBe('off');
});

test('isFeatureEnabled reflects saved config', () => {
  const { saveConfig, isFeatureEnabled } = require('./config');
  saveConfig({ features: { board: false } });
  expect(isFeatureEnabled('board')).toBe(false);
  expect(isFeatureEnabled('projects')).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/state/config.test.js`
Expected: FAIL — `Cannot find module './config'`

- [ ] **Step 3: Write `server/state/config.js`**

```js
const { readState, writeState } = require('./store');

const DEFAULT_CONFIG = {
  features: {
    board: true,
    insights: true,
    projects: true,
    context: true,
    automations: true,
    cost: true,
    fiveHourWindow: true,
    vectorMap: true,
  },
  motion: 'full', // 'full' | 'reduced' | 'off'
  theme: 'dark',
  tokenTarget: 20000000,
  scanOptOut: [],
};

function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function loadConfig() {
  return deepMerge(DEFAULT_CONFIG, readState('config.json', {}));
}

function saveConfig(patch) {
  const merged = deepMerge(loadConfig(), patch);
  writeState('config.json', merged);
  return merged;
}

function isFeatureEnabled(key) {
  return loadConfig().features[key] !== false;
}

module.exports = { DEFAULT_CONFIG, loadConfig, saveConfig, isFeatureEnabled, deepMerge };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/state/config.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/state/config.js server/state/config.test.js
git commit -m "feat: add config store with feature toggles and deep-merged defaults"
```

---

### Task 4: Bounded project-doc scanner

**Files:**
- Create: `server/lib/scanProjectDocs.js`
- Test: `server/lib/scanProjectDocs.test.js`

**Interfaces:**
- Produces: `scanProjectDocs(roots, opts): { file, root }[]` — walks each existing root, returns absolute paths of `*.md` files at depth ≤ `opts.maxDepth` (default 3), size ≤ `opts.maxBytes` (default 512*1024), skipping dir names in a skip-set (`node_modules`, `.git`, `build`, `dist`, `.next`, `Pods`, `.gradle`, `DerivedData`). Missing roots are skipped. Task 5 consumes this.

- [ ] **Step 1: Write the failing test**

```js
// server/lib/scanProjectDocs.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scanProjectDocs } = require('./scanProjectDocs');

test('finds .md within depth, skips node_modules and oversized files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  fs.writeFileSync(path.join(root, 'README.md'), '# hi');
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'PLAN.md'), '# plan');
  fs.mkdirSync(path.join(root, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(root, 'node_modules', 'pkg', 'SKIP.md'), '# skip');
  fs.writeFileSync(path.join(root, 'BIG.md'), 'x'.repeat(600 * 1024));

  const found = scanProjectDocs([root, '/does/not/exist']).map((f) => path.basename(f.file)).sort();
  expect(found).toEqual(['PLAN.md', 'README.md']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/lib/scanProjectDocs.test.js`
Expected: FAIL — `Cannot find module './scanProjectDocs'`

- [ ] **Step 3: Write `server/lib/scanProjectDocs.js`**

```js
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'build', 'dist', '.next', 'Pods', '.gradle', 'DerivedData']);

function scanProjectDocs(roots, opts = {}) {
  const maxDepth = opts.maxDepth || 3;
  const maxBytes = opts.maxBytes || 512 * 1024;
  const results = [];

  for (const root of roots) {
    if (!root || !fs.existsSync(root)) continue;
    walk(root, root, 0);
  }
  return results;

  function walk(dir, root, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        walk(full, root, depth + 1);
      } else if (e.isFile() && e.name.endsWith('.md')) {
        try {
          if (fs.statSync(full).size <= maxBytes) results.push({ file: full, root });
        } catch (err) {
          /* skip unreadable */
        }
      }
    }
  }
}

module.exports = { scanProjectDocs, SKIP_DIRS };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/lib/scanProjectDocs.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/lib/scanProjectDocs.js server/lib/scanProjectDocs.test.js
git commit -m "feat: add bounded read-only project .md scanner"
```

---

### Task 5: Pending-item extraction

**Files:**
- Create: `server/parsers/pendingItems.js`
- Create: `server/parsers/__fixtures__/memory-sample.md`
- Create: `server/parsers/__fixtures__/plan-sample.md`
- Test: `server/parsers/pendingItems.test.js`

**Interfaces:**
- Produces:
  - `severityFor(line): 'blocker'|'high'|'medium'|'low'|'none'` — from emoji (🔴→blocker, 🟠→high, 🟡→medium, 🟢→low) then keyword fallback (`blocking`→blocker; `remaining`/`missing`/`next step`→high; `pending`/`todo`→medium).
  - `parseDueDate(text, nowYear): string|null` — ISO `YYYY-MM-DD` from `YYYY-MM-DD`, or `Mon D[, YYYY]` / `due Mon D`; when no year, uses `nowYear`. Returns null if none.
  - `hashId(sourceFile, text): string` — stable 12-char id.
  - `extractPendingItems(text, sourceFile, project): Item[]` where `Item = { id, title, project, sourceFile, heading, severity, dueDate, checked, kind }`. `kind` is `'checkbox'` (from `- [ ]`/`- [x]`, `checked` boolean) or `'severity'` (from a severity-marked bullet/line, `checked: null`).
  Task 6 (collapse) and Task 9 (assemble) consume `extractPendingItems`.

- [ ] **Step 1: Write the fixtures**

```md
<!-- server/parsers/__fixtures__/memory-sample.md -->
# Play Store Checklist

## 🔴 Blocking
1. No release signing config at all.
2. targetSdk 34 fails policy — bump before Aug 31 2026.

## 🟡 Nice to have
- Store listing assets still to create.
```

```md
<!-- server/parsers/__fixtures__/plan-sample.md -->
# Build Plan

## Task 1
- [x] Scaffold backend
- [ ] Wire the router
- [ ] Add the tests
```

- [ ] **Step 2: Write the failing test**

```js
// server/parsers/pendingItems.test.js
const fs = require('fs');
const path = require('path');
const { severityFor, parseDueDate, extractPendingItems } = require('./pendingItems');

test('severityFor reads emoji then keywords', () => {
  expect(severityFor('🔴 signing')).toBe('blocker');
  expect(severityFor('🟡 assets')).toBe('medium');
  expect(severityFor('Remaining: port GPS')).toBe('high');
  expect(severityFor('just a note')).toBe('none');
});

test('parseDueDate handles ISO and month-name forms', () => {
  expect(parseDueDate('due 2026-08-31 something', 2026)).toBe('2026-08-31');
  expect(parseDueDate('bump before Aug 31 2026', 2026)).toBe('2026-08-31');
  expect(parseDueDate('by Aug 31', 2026)).toBe('2026-08-31');
  expect(parseDueDate('no date here', 2026)).toBeNull();
});

test('extractPendingItems pulls severity items and checkbox items', () => {
  const file = path.join(__dirname, '__fixtures__', 'memory-sample.md');
  const items = extractPendingItems(fs.readFileSync(file, 'utf8'), file, 'KidDrop');
  const signing = items.find((i) => i.title.includes('signing config'));
  expect(signing.severity).toBe('blocker');
  expect(signing.kind).toBe('severity');
  expect(signing.checked).toBeNull();
  const sdk = items.find((i) => i.title.includes('targetSdk'));
  expect(sdk.dueDate).toBe('2026-08-31');
});

test('extractPendingItems reads checkboxes with checked state and heading', () => {
  const file = path.join(__dirname, '__fixtures__', 'plan-sample.md');
  const items = extractPendingItems(fs.readFileSync(file, 'utf8'), file, 'Dash');
  const wire = items.find((i) => i.title === 'Wire the router');
  expect(wire.kind).toBe('checkbox');
  expect(wire.checked).toBe(false);
  expect(wire.heading).toBe('Task 1');
  const scaffold = items.find((i) => i.title === 'Scaffold backend');
  expect(scaffold.checked).toBe(true);
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx jest server/parsers/pendingItems.test.js`
Expected: FAIL — `Cannot find module './pendingItems'`

- [ ] **Step 4: Write `server/parsers/pendingItems.js`**

```js
const crypto = require('crypto');

const MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function severityFor(line) {
  if (line.includes('🔴')) return 'blocker';
  if (line.includes('🟠')) return 'high';
  if (line.includes('🟡')) return 'medium';
  if (line.includes('🟢')) return 'low';
  const l = line.toLowerCase();
  if (l.includes('blocking') || l.includes('blocker')) return 'blocker';
  if (l.includes('remaining') || l.includes('missing') || l.includes('next step')) return 'high';
  if (l.includes('pending') || l.includes('todo')) return 'medium';
  return 'none';
}

function parseDueDate(text, nowYear) {
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/i);
  if (m) {
    const mm = MONTHS[m[1].toLowerCase().slice(0, 3)];
    const dd = String(m[2]).padStart(2, '0');
    const yyyy = m[3] || String(nowYear);
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

function hashId(sourceFile, text) {
  return crypto.createHash('sha1').update(`${sourceFile}::${text.trim()}`).digest('hex').slice(0, 12);
}

function cleanTitle(raw) {
  return raw
    .replace(/^[-*]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .replace(/[🔴🟠🟡🟢]/g, '')
    .replace(/\*\*/g, '')
    .trim();
}

function extractPendingItems(text, sourceFile, project) {
  const items = [];
  const nowYear = new Date().getFullYear();
  let heading = null;
  let headingSeverity = 'none';

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trimEnd();
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) {
      heading = cleanTitle(h[1]);
      headingSeverity = severityFor(h[1]);
      continue;
    }

    const cb = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (cb) {
      const title = cleanTitle(cb[2]);
      if (!title) continue;
      items.push({
        id: hashId(sourceFile, title),
        title, project, sourceFile, heading,
        severity: severityFor(line),
        dueDate: parseDueDate(line, nowYear),
        checked: cb[1].toLowerCase() === 'x',
        kind: 'checkbox',
      });
      continue;
    }

    const bullet = line.match(/^\s*(?:[-*]\s+|\d+\.\s+)(.*)$/);
    if (bullet) {
      const sev = severityFor(line) !== 'none' ? severityFor(line) : headingSeverity;
      if (sev === 'none') continue; // only keep severity-signalled bullets
      const title = cleanTitle(bullet[1]);
      if (!title) continue;
      items.push({
        id: hashId(sourceFile, title),
        title, project, sourceFile, heading,
        severity: sev,
        dueDate: parseDueDate(line, nowYear),
        checked: null,
        kind: 'severity',
      });
    }
  }
  return items;
}

module.exports = { severityFor, parseDueDate, hashId, extractPendingItems };
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx jest server/parsers/pendingItems.test.js`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/parsers/pendingItems.js server/parsers/pendingItems.test.js server/parsers/__fixtures__/memory-sample.md server/parsers/__fixtures__/plan-sample.md
git commit -m "feat: extract pending items (severity + checkbox) from markdown"
```

---

### Task 6: Collapse rule

**Files:**
- Create: `server/board/collapse.js`
- Test: `server/board/collapse.test.js`

**Interfaces:**
- Consumes: `Item` shape from Task 5.
- Produces: `collapseItems(items): Card[]` where a `Card` is either an individual item `{ ...item, collapsed: false }` or, when a single `sourceFile` contributes more than 5 `kind:'checkbox'` items, one merged card `{ collapsed: true, id, sourceFile, heading: null, project, title, itemCount, doneCount, severity: 'none', dueDate: null, checked: null, items: Item[] }` with `title` = "<basename> — N steps". Severity items are never collapsed. Task 9 consumes this.

- [ ] **Step 1: Write the failing test**

```js
// server/board/collapse.test.js
const { collapseItems } = require('./collapse');

function cb(id, file, checked) {
  return { id, title: 't' + id, project: 'P', sourceFile: file, heading: null, severity: 'none', dueDate: null, checked, kind: 'checkbox' };
}

test('collapses >5 checkbox items from one file, keeps severity items individual', () => {
  const many = Array.from({ length: 7 }, (_, i) => cb(i, '/a/plan.md', i < 2));
  const sev = { id: 'x', title: 'blocker', project: 'P', sourceFile: '/a/mem.md', heading: null, severity: 'blocker', dueDate: null, checked: null, kind: 'severity' };
  const cards = collapseItems([...many, sev]);

  const collapsed = cards.find((c) => c.collapsed);
  expect(collapsed).toBeTruthy();
  expect(collapsed.itemCount).toBe(7);
  expect(collapsed.doneCount).toBe(2);
  expect(collapsed.title).toContain('plan.md');
  expect(cards.some((c) => c.id === 'x' && !c.collapsed)).toBe(true);
});

test('does not collapse when a file has 5 or fewer checkbox items', () => {
  const few = Array.from({ length: 4 }, (_, i) => cb(i, '/a/plan.md', false));
  const cards = collapseItems(few);
  expect(cards.every((c) => !c.collapsed)).toBe(true);
  expect(cards).toHaveLength(4);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/board/collapse.test.js`
Expected: FAIL — `Cannot find module './collapse'`

- [ ] **Step 3: Write `server/board/collapse.js`**

```js
const path = require('path');
const crypto = require('crypto');

function collapseItems(items) {
  const checkboxByFile = new Map();
  const passthrough = [];

  for (const item of items) {
    if (item.kind === 'checkbox') {
      if (!checkboxByFile.has(item.sourceFile)) checkboxByFile.set(item.sourceFile, []);
      checkboxByFile.get(item.sourceFile).push(item);
    } else {
      passthrough.push({ ...item, collapsed: false });
    }
  }

  const cards = [...passthrough];
  for (const [sourceFile, group] of checkboxByFile.entries()) {
    if (group.length > 5) {
      const doneCount = group.filter((g) => g.checked === true).length;
      const base = path.basename(sourceFile);
      cards.push({
        collapsed: true,
        id: crypto.createHash('sha1').update('collapse::' + sourceFile).digest('hex').slice(0, 12),
        sourceFile,
        heading: null,
        project: group[0].project,
        title: `${base} — ${group.length} steps`,
        itemCount: group.length,
        doneCount,
        severity: 'none',
        dueDate: null,
        checked: null,
        items: group,
      });
    } else {
      for (const g of group) cards.push({ ...g, collapsed: false });
    }
  }
  return cards;
}

module.exports = { collapseItems };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/board/collapse.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/board/collapse.js server/board/collapse.test.js
git commit -m "feat: collapse >5 checkbox items per file into one checklist card"
```

---

### Task 7: Column assignment + override application

**Files:**
- Create: `server/board/columns.js`
- Test: `server/board/columns.test.js`

**Interfaces:**
- Consumes: `Card` shape from Task 6.
- Produces:
  - `autoColumn(card, now): 'backlog'|'next'|'done'` — collapsed checklist card with `doneCount === itemCount` → done; individual `checked === true` → done; `severity === 'blocker'` OR (`dueDate` within 60 days of `now`) → next; else backlog. (`inprogress` is never auto-assigned.)
  - `applyOverrides(cards, overrides, now): { columns: { backlog, next, inprogress, done }, dismissed: string[] }` — `overrides = { columns: { [id]: colKey }, dismissed: string[] }`; dismissed ids are filtered out; an override column wins over the auto column. Task 9 consumes this.

- [ ] **Step 1: Write the failing test**

```js
// server/board/columns.test.js
const { autoColumn, applyOverrides } = require('./columns');

const NOW = new Date('2026-07-15T00:00:00Z').getTime();

test('autoColumn routes by checked, severity, and due date', () => {
  expect(autoColumn({ checked: true, collapsed: false, severity: 'none', dueDate: null }, NOW)).toBe('done');
  expect(autoColumn({ checked: null, collapsed: false, severity: 'blocker', dueDate: null }, NOW)).toBe('next');
  expect(autoColumn({ checked: false, collapsed: false, severity: 'none', dueDate: '2026-08-01' }, NOW)).toBe('next');
  expect(autoColumn({ checked: false, collapsed: false, severity: 'none', dueDate: '2027-01-01' }, NOW)).toBe('backlog');
  expect(autoColumn({ collapsed: true, itemCount: 3, doneCount: 3 }, NOW)).toBe('done');
  expect(autoColumn({ collapsed: true, itemCount: 3, doneCount: 1, severity: 'none', dueDate: null }, NOW)).toBe('backlog');
});

test('applyOverrides moves, dismisses, and buckets into four columns', () => {
  const cards = [
    { id: 'a', checked: null, collapsed: false, severity: 'blocker', dueDate: null },
    { id: 'b', checked: false, collapsed: false, severity: 'none', dueDate: null },
    { id: 'c', checked: true, collapsed: false, severity: 'none', dueDate: null },
  ];
  const result = applyOverrides(cards, { columns: { b: 'inprogress' }, dismissed: ['c'] }, NOW);
  expect(result.columns.next.map((x) => x.id)).toEqual(['a']);
  expect(result.columns.inprogress.map((x) => x.id)).toEqual(['b']);
  expect(result.columns.done).toEqual([]);
  expect(result.dismissed).toEqual(['c']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/board/columns.test.js`
Expected: FAIL — `Cannot find module './columns'`

- [ ] **Step 3: Write `server/board/columns.js`**

```js
const SIXTY_DAYS = 60 * 86400000;

function autoColumn(card, now) {
  if (card.collapsed) {
    return card.itemCount > 0 && card.doneCount === card.itemCount ? 'done' : 'backlog';
  }
  if (card.checked === true) return 'done';
  if (card.severity === 'blocker') return 'next';
  if (card.dueDate) {
    const due = new Date(card.dueDate).getTime();
    if (!Number.isNaN(due) && due - now <= SIXTY_DAYS) return 'next';
  }
  return 'backlog';
}

function applyOverrides(cards, overrides, now) {
  const ov = overrides || {};
  const colOverrides = ov.columns || {};
  const dismissed = ov.dismissed || [];
  const dismissedSet = new Set(dismissed);
  const columns = { backlog: [], next: [], inprogress: [], done: [] };

  for (const card of cards) {
    if (dismissedSet.has(card.id)) continue;
    const col = colOverrides[card.id] || autoColumn(card, now);
    (columns[col] || columns.backlog).push(card);
  }
  return { columns, dismissed };
}

module.exports = { autoColumn, applyOverrides };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/board/columns.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/board/columns.js server/board/columns.test.js
git commit -m "feat: auto-assign board columns and apply user overrides"
```

---

### Task 8: Discover pending-item source roots

**Files:**
- Create: `server/board/sources.js`
- Test: `server/board/sources.test.js`

**Interfaces:**
- Consumes: `parseAllSessionsCached` (existing, `server/parsers/sessionsCached.js`) for project dirs; `CLAUDE_HOME` (existing `server/lib/paths.js`).
- Produces: `memoryAndPlanFiles(claudeHome): string[]` — absolute paths of `*.md` under `<claudeHome>/projects/**/memory/` and `<claudeHome>/plans/`. `projectRootsFromSessions(sessions): string[]` — unique existing `projectDir`s. Task 9 consumes both.

- [ ] **Step 1: Write the failing test**

```js
// server/board/sources.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { memoryAndPlanFiles, projectRootsFromSessions } = require('./sources');

test('memoryAndPlanFiles finds memory and plan markdown', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'a.md'), '# a');
  fs.mkdirSync(path.join(home, 'plans'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plans', 'p.md'), '# p');

  const found = memoryAndPlanFiles(home).map((f) => path.basename(f)).sort();
  expect(found).toEqual(['a.md', 'p.md']);
});

test('projectRootsFromSessions returns unique existing dirs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
  const sessions = [
    { projectDir: dir }, { projectDir: dir }, { projectDir: '/nope/missing' },
  ];
  expect(projectRootsFromSessions(sessions)).toEqual([dir]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/board/sources.test.js`
Expected: FAIL — `Cannot find module './sources'`

- [ ] **Step 3: Write `server/board/sources.js`**

```js
const fs = require('fs');
const path = require('path');

function listMd(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f));
  } catch (err) {
    return [];
  }
}

function memoryAndPlanFiles(claudeHome) {
  const files = [];
  const projectsRoot = path.join(claudeHome, 'projects');
  try {
    for (const entry of fs.readdirSync(projectsRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) files.push(...listMd(path.join(projectsRoot, entry.name, 'memory')));
    }
  } catch (err) {
    /* no projects dir */
  }
  files.push(...listMd(path.join(claudeHome, 'plans')));
  return files;
}

function projectRootsFromSessions(sessions) {
  const seen = new Set();
  for (const s of sessions) {
    if (s.projectDir && !seen.has(s.projectDir) && fs.existsSync(s.projectDir)) seen.add(s.projectDir);
  }
  return Array.from(seen);
}

module.exports = { memoryAndPlanFiles, projectRootsFromSessions };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/board/sources.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/board/sources.js server/board/sources.test.js
git commit -m "feat: discover memory/plan/project markdown sources for the board"
```

---

### Task 9: Board assembly

**Files:**
- Create: `server/board/assemble.js`
- Test: `server/board/assemble.test.js`

**Interfaces:**
- Consumes: `scanProjectDocs` (Task 4), `extractPendingItems` (Task 5), `collapseItems` (Task 6), `applyOverrides` (Task 7), `memoryAndPlanFiles`/`projectRootsFromSessions` (Task 8).
- Produces: `assembleBoard({ claudeHome, sessions, overrides, now, scanOptOut }): { columns, dismissed, counts }` — reads every source file, derives a project label from the file's root basename (or `'~/.claude'` for memory/plan files), extracts + collapses + column-assigns, and returns `counts = { backlog, next, inprogress, done }`. Roots listed in `scanOptOut` are excluded. Task 10 (route) consumes this.

- [ ] **Step 1: Write the failing test**

```js
// server/board/assemble.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { assembleBoard } = require('./assemble');

test('assembleBoard reads memory + project docs into four columns', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(
    path.join(home, 'projects', 'proj', 'memory', 'm.md'),
    '# Checklist\n## 🔴 Blocking\n- No signing config\n'
  );
  const projRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'MyApp-'));
  fs.writeFileSync(path.join(projRoot, 'TODO.md'), '# TODO\n- [ ] ship it\n');

  const board = assembleBoard({
    claudeHome: home,
    sessions: [{ projectDir: projRoot }],
    overrides: {},
    now: new Date('2026-07-15T00:00:00Z').getTime(),
    scanOptOut: [],
  });

  expect(board.columns.next.some((c) => c.title.includes('No signing config'))).toBe(true);
  expect(board.columns.backlog.some((c) => c.title === 'ship it')).toBe(true);
  expect(board.counts.next).toBeGreaterThanOrEqual(1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/board/assemble.test.js`
Expected: FAIL — `Cannot find module './assemble'`

- [ ] **Step 3: Write `server/board/assemble.js`**

```js
const fs = require('fs');
const path = require('path');
const { scanProjectDocs } = require('../lib/scanProjectDocs');
const { extractPendingItems } = require('../parsers/pendingItems');
const { collapseItems } = require('./collapse');
const { applyOverrides } = require('./columns');
const { memoryAndPlanFiles, projectRootsFromSessions } = require('./sources');

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    return null;
  }
}

function assembleBoard({ claudeHome, sessions, overrides, now, scanOptOut }) {
  const optOut = new Set(scanOptOut || []);
  const items = [];

  for (const file of memoryAndPlanFiles(claudeHome)) {
    const text = readText(file);
    if (text) items.push(...extractPendingItems(text, file, '~/.claude'));
  }

  const roots = projectRootsFromSessions(sessions).filter((r) => !optOut.has(r));
  for (const { file, root } of scanProjectDocs(roots)) {
    const text = readText(file);
    if (text) items.push(...extractPendingItems(text, file, path.basename(root)));
  }

  const cards = collapseItems(items);
  const { columns, dismissed } = applyOverrides(cards, overrides, now);
  const counts = {
    backlog: columns.backlog.length,
    next: columns.next.length,
    inprogress: columns.inprogress.length,
    done: columns.done.length,
  };
  return { columns, dismissed, counts };
}

module.exports = { assembleBoard };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/board/assemble.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/board/assemble.js server/board/assemble.test.js
git commit -m "feat: assemble board from all markdown sources with overrides"
```

---

### Task 10: Board + config API routes

**Files:**
- Create: `server/routes/board.js`
- Create: `server/routes/config.js`
- Modify: `server/index.js` — mount both routers
- Test: `server/routes/board.test.js`

**Interfaces:**
- Consumes: `assembleBoard` (Task 9), `parseAllSessionsCached` (existing), `loadConfig`/`saveConfig`/`isFeatureEnabled` (Task 3), `readState`/`writeState` (Task 2), `CLAUDE_HOME`/`CLAUDE_PROJECTS` (existing).
- Produces: `GET /api/board` → `{ enabled, columns, counts }` (`enabled:false` with empty columns when the `board` feature is off); `POST /api/board/override` (body `{ id, column }` or `{ id, dismissed:true }`) persists to `board.json` and returns the fresh board; `GET /api/config` → config; `POST /api/config` → merged config. Task 11 (frontend) calls these.

- [ ] **Step 1: Write the failing test**

```js
// server/routes/board.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  fs.mkdirSync(path.join(home, 'projects', 'proj', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(home, 'projects', 'proj', 'memory', 'm.md'), '# C\n## 🔴 Blocking\n- Fix signing\n');
  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  fs.writeFileSync(path.join(home, '..', path.basename(home) + '.claude.json'), '{}');

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(home, '..', path.basename(home) + '.claude.json');
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/board returns columns and counts', async () => {
  const res = await request(app).get('/api/board');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  expect(res.body.columns.next.some((c) => c.title.includes('Fix signing'))).toBe(true);
});

test('POST /api/board/override moves a card and persists', async () => {
  const board = (await request(app).get('/api/board')).body;
  const card = board.columns.next[0];
  const res = await request(app).post('/api/board/override').send({ id: card.id, column: 'inprogress' });
  expect(res.status).toBe(200);
  expect(res.body.columns.inprogress.some((c) => c.id === card.id)).toBe(true);
});

test('GET /api/config exposes feature toggles', async () => {
  const res = await request(app).get('/api/config');
  expect(res.body.features.board).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/routes/board.test.js`
Expected: FAIL — 404s (routes not mounted yet)

- [ ] **Step 3: Write `server/routes/config.js`**

```js
const express = require('express');
const { loadConfig, saveConfig } = require('../state/config');

const router = express.Router();

router.get('/', (req, res) => res.json(loadConfig()));
router.post('/', (req, res) => res.json(saveConfig(req.body || {})));

module.exports = router;
```

- [ ] **Step 4: Write `server/routes/board.js`**

```js
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { assembleBoard } = require('../board/assemble');
const { readState, writeState } = require('../state/store');
const { loadConfig, isFeatureEnabled } = require('../state/config');
const { CLAUDE_HOME, CLAUDE_PROJECTS } = require('../lib/paths');

const router = express.Router();

async function buildBoard() {
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const overrides = readState('board.json', { columns: {}, dismissed: [] });
  const cfg = loadConfig();
  const board = assembleBoard({
    claudeHome: CLAUDE_HOME,
    sessions,
    overrides,
    now: Date.now(),
    scanOptOut: cfg.scanOptOut,
  });
  return { enabled: true, columns: board.columns, counts: board.counts };
}

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('board')) {
    return res.json({ enabled: false, columns: { backlog: [], next: [], inprogress: [], done: [] }, counts: { backlog: 0, next: 0, inprogress: 0, done: 0 } });
  }
  res.json(await buildBoard());
});

router.post('/override', async (req, res) => {
  const { id, column, dismissed } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  const state = readState('board.json', { columns: {}, dismissed: [] });
  state.columns = state.columns || {};
  state.dismissed = state.dismissed || [];
  if (dismissed) {
    if (!state.dismissed.includes(id)) state.dismissed.push(id);
  } else if (column) {
    state.columns[id] = column;
  }
  writeState('board.json', state);
  res.json(await buildBoard());
});

module.exports = router;
```

- [ ] **Step 5: Mount both routers in `server/index.js`**

Add after the existing `const apiRouter = require('./routes/api');` line:

```js
const boardRouter = require('./routes/board');
const configRouter = require('./routes/config');
```

Add after the existing `app.use('/api', apiRouter);` line (Express 5 needs `express.json()` for POST bodies — add it above the mounts if not present):

```js
app.use(express.json());
app.use('/api/board', boardRouter);
app.use('/api/config', configRouter);
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx jest`
Expected: PASS (all suites)

- [ ] **Step 7: Commit**

```bash
git add server/routes/board.js server/routes/config.js server/index.js server/routes/board.test.js
git commit -m "feat: add /api/board and /api/config routes with feature gating"
```

---

### Task 11: Motion primitives

**Files:**
- Create: `frontend/src/motion/MotionProvider.jsx`
- Create: `frontend/src/motion/primitives.jsx`
- Test: `frontend/src/motion/primitives.test.jsx`

**Interfaces:**
- Produces:
  - `MotionProvider` + `useMotionLevel()` — React context holding `'full'|'reduced'|'off'`, default `'full'`, settable via `setMotionLevel`.
  - `CountUp({ value, className })` — animates 0→value; when motion is `'off'` renders `value` immediately.
  - `Reveal({ children, className })` — scroll/enter reveal wrapper; `'off'` renders children with no animation.
  Task 12 (Board screen) consumes these. Full app wiring lands in later phases.

- [ ] **Step 1: Write the failing test**

```jsx
// frontend/src/motion/primitives.test.jsx
import { render, screen } from '@testing-library/react';
import { test, expect } from 'vitest';
import { MotionProvider } from './MotionProvider';
import { CountUp } from './primitives';

test('CountUp renders the final value immediately when motion is off', () => {
  render(
    <MotionProvider initialLevel="off">
      <CountUp value={42} />
    </MotionProvider>
  );
  expect(screen.getByText('42')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/motion/primitives.test.jsx`
Expected: FAIL — modules don't exist

- [ ] **Step 3: Write `frontend/src/motion/MotionProvider.jsx`**

```jsx
import { createContext, useContext, useState } from 'react';

const MotionCtx = createContext({ level: 'full', setLevel: () => {} });

export function MotionProvider({ children, initialLevel = 'full' }) {
  const [level, setLevel] = useState(initialLevel);
  return <MotionCtx.Provider value={{ level, setLevel }}>{children}</MotionCtx.Provider>;
}

export function useMotionLevel() {
  return useContext(MotionCtx);
}
```

- [ ] **Step 4: Write `frontend/src/motion/primitives.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMotionLevel } from './MotionProvider';

export function CountUp({ value, className }) {
  const { level } = useMotionLevel();
  const [display, setDisplay] = useState(level === 'off' ? value : 0);

  useEffect(() => {
    if (level === 'off') { setDisplay(value); return; }
    const duration = level === 'reduced' ? 250 : 800;
    const start = performance.now();
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      setDisplay(Math.round(value * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, level]);

  return <span className={className}>{display}</span>;
}

export function Reveal({ children, className }) {
  const { level } = useMotionLevel();
  if (level === 'off') return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: level === 'reduced' ? 0.15 : 0.4 }}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/motion/primitives.test.jsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/motion/
git commit -m "feat: add reusable motion primitives (MotionProvider, CountUp, Reveal)"
```

---

### Task 12: Board screen + API client + nav

**Files:**
- Modify: `frontend/src/api.js` — add `fetchBoard`, `saveBoardOverride`, `fetchConfig`
- Create: `frontend/src/screens/Board.jsx`
- Create: `frontend/src/screens/Board.test.jsx`
- Modify: `frontend/src/App.jsx` — add Board nav entry + wrap in MotionProvider

**Interfaces:**
- Consumes: `fetchBoard()`, `saveBoardOverride(body)` from `api.js`; `/api/board` shape from Task 10; motion primitives from Task 11.
- Produces: default export `Board`. Nav gains a "Board" tab.

- [ ] **Step 1: Add API client functions to `frontend/src/api.js`**

```js
// append to frontend/src/api.js
export function fetchBoard() {
  return getJson(`${BASE}/board`);
}

export function fetchConfig() {
  return getJson(`${BASE}/config`);
}

export async function saveBoardOverride(body) {
  const res = await fetch(`${BASE}/board/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('override failed');
  return res.json();
}
```

- [ ] **Step 2: Write the failing test**

```jsx
// frontend/src/screens/Board.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Board from './Board';

test('renders the four columns and a card title', async () => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        enabled: true,
        counts: { backlog: 0, next: 1, inprogress: 0, done: 0 },
        columns: {
          backlog: [], inprogress: [], done: [],
          next: [{ id: 'a', title: 'Fix signing config', project: 'KidDrop', severity: 'blocker', dueDate: null, collapsed: false, checked: null }],
        },
      }),
    })
  );

  render(<MotionProvider initialLevel="off"><Board /></MotionProvider>);
  await waitFor(() => expect(screen.getByText('Fix signing config')).toBeInTheDocument());
  expect(screen.getByText('Next Up')).toBeInTheDocument();
  expect(screen.getByText('Backlog')).toBeInTheDocument();
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Board.test.jsx`
Expected: FAIL — `Board` doesn't exist

- [ ] **Step 4: Write `frontend/src/screens/Board.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchBoard, saveBoardOverride } from '../api';

const COLUMNS = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'next', label: 'Next Up' },
  { key: 'inprogress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

const SEV_COLOR = {
  blocker: 'border-l-red-500',
  high: 'border-l-amber-500',
  medium: 'border-l-yellow-500',
  low: 'border-l-green-500',
  none: 'border-l-indigo-500',
};

export default function Board() {
  const [board, setBoard] = useState(null);
  const [dragId, setDragId] = useState(null);

  useEffect(() => { fetchBoard().then(setBoard).catch(() => setBoard(null)); }, []);

  async function drop(column) {
    if (!dragId) return;
    const updated = await saveBoardOverride({ id: dragId, column });
    setBoard(updated);
    setDragId(null);
  }

  if (!board) return <p className="text-slate-400">Loading your board…</p>;
  if (board.enabled === false) return <p className="text-slate-400">Board is turned off in Settings.</p>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {COLUMNS.map((col) => (
        <div
          key={col.key}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => drop(col.key)}
          className="bg-slate-900/60 rounded-xl p-3 min-h-[200px]"
        >
          <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-3 flex justify-between">
            <span>{col.label}</span>
            <span className="text-slate-600">{board.counts[col.key]}</span>
          </h3>
          <div className="flex flex-col gap-2">
            {board.columns[col.key].map((card) => (
              <motion.div
                key={card.id}
                layout
                draggable
                onDragStart={() => setDragId(card.id)}
                whileHover={{ scale: 1.02 }}
                className={`cursor-grab bg-slate-800 rounded-lg p-3 border-l-4 ${SEV_COLOR[card.severity] || SEV_COLOR.none}`}
              >
                <div className="text-sm text-slate-100">
                  {card.collapsed ? `${card.title}` : card.title}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                  <span>{card.project}</span>
                  {card.dueDate && <span className="text-red-400">due {card.dueDate}</span>}
                  {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/screens/Board.test.jsx`
Expected: PASS

- [ ] **Step 6: Add Board to `frontend/src/App.jsx`**

Add the import with the other screen imports:

```jsx
import Board from './screens/Board';
import { MotionProvider } from './motion/MotionProvider';
```

Add `board` to the `SCREENS` map (after `home`):

```jsx
  board: { label: 'Board', component: Board },
```

Wrap the returned `<div>` in `<MotionProvider>`:

```jsx
  return (
    <MotionProvider>
      <div className="min-h-screen bg-slate-950 text-slate-100">
        {/* existing nav + main unchanged */}
      </div>
    </MotionProvider>
  );
```

- [ ] **Step 7: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS (existing App test still finds all labels; Board test passes)

- [ ] **Step 8: Commit**

```bash
git add frontend/src/api.js frontend/src/screens/Board.jsx frontend/src/screens/Board.test.jsx frontend/src/App.jsx
git commit -m "feat: add drag-and-drop Board screen with nav entry and motion"
```

---

### Task 13: Full-stack verification

**Files:**
- No new files — verifies Tasks 1–12 against real data.

- [ ] **Step 1: Run full backend suite**

Run: `npx jest`
Expected: PASS (all suites)

- [ ] **Step 2: Run full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS

- [ ] **Step 3: Start dev servers and open the Board**

Run: `npm run dev`, open the frontend URL, click the **Board** tab. Confirm:
- Four columns render with real pending items (e.g. KidDrop Play Store blockers in Next Up).
- A large plan file appears as a single collapsed "N steps" card, not dozens of cards.
- Dragging a card to another column persists across a page reload (written to `~/.claude-dashboard/board.json`).

- [ ] **Step 4: Commit the verified state**

```bash
git commit --allow-empty -m "chore: verify Board phase against real Claude data"
```
