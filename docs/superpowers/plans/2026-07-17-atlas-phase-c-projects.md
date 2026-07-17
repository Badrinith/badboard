# Atlas Phase C — Projects Screen

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Atlas **Projects** screen — a card grid of the projects you have actually worked in, each with a stylised preview, detected stack, edit-weighted activity, status, and cost — backed by a rewritten `/api/projects`.

**Architecture:** Sessions' working directories are useless for this (real users run Claude from `$HOME`, which yields the home dir as "a project"). Instead, projects are **discovered from the file paths Claude actually touched**: capture `file_path` from `tool_use` inputs, walk each path up to its project root (preferring `.git`, falling back to package manifests), filter noise, and group. Stack is detected from marker files in that root. Status comes from a recency heuristic, overridable and persisted to the app's own state dir.

**Tech Stack:** Node.js, Express 5, Jest + Supertest, React 19 (Vite), plain CSS tokens, Vitest + @testing-library/react.

## Global Constraints

- Plain JavaScript/JSX only — no TypeScript.
- **`docs/design/atlas-prototype.html` is the canonical visual reference.** Copy the PROJECTS CSS and markup structure from it verbatim. Do not invent colours, class names, or spacing.
- Style only through existing Atlas tokens. Never hardcode a hex in a component. Amber = live/you; teal = data. Numerals/labels use `--mono`.
- **LOCAL INFRASTRUCTURE ONLY.** No network calls, no new runtime dependencies, no external services. Everything reads the local filesystem.
- **READ-ONLY** over `~/.claude` and every scanned project repo. The only writable location is the app state dir (`~/.claude-dashboard/`, via `writeState`).
- **Privacy:** file *paths* and marker-file *existence* are metadata and may be read. Never read, parse, or emit source code or conversation text. `package.json` may be parsed for name/deps only.
- Malformed/partial JSONL and unreadable files are skipped, never fatal. A fresh install with no data must render an empty state, not a 500.
- Backend tests: `npx jest` from repo root. Frontend: `npx vitest run` from `frontend/`. Both suites stay green.

## Verified discovery behaviour (do not re-derive)

This approach was prototyped against real data before this plan was written. On a real `~/.claude` it yields:

```
571 edits  ~/Documents/KidDrop                     (*.xcodeproj)
327 edits  ~/AndroidStudioProjects/KidDropAndroid  (build.gradle.kts)
 66 edits  ~/ClaudeMeter                           (.git only — no manifest)
 37 edits  ~/ClaudeDashboard                       (package.json)
 21 edits  ~/Downloads/.../ObsidianWeather
```

Three behaviours are load-bearing and must be preserved:
1. **`.git` wins over a package manifest.** It collapses nested duplicates — without it you get both `KidDropAndroid/app` and `KidDropAndroid`, and both `ClaudeDashboard` and `ClaudeDashboard/frontend`.
2. **A `.git`-only directory is still a project.** ClaudeMeter has no manifest at all; manifest-only detection loses it.
3. **The exclude list is required.** Without it, `/private/tmp/**` scratchpads and `~/.claude/plugins/cache/**` show up as projects.

---

### Task 1: Capture touched file paths in the session parser

**Files:**
- Modify: `server/parsers/sessions.js`
- Modify: `server/parsers/sessions.test.js`
- Create: `server/parsers/__fixtures__/paths-session.jsonl`

**Interfaces:**
- Produces: one NEW field on the existing `Session` shape (everything else unchanged): `filePaths: string[]` — every absolute path seen in a `tool_use` block's `input` under the keys `file_path`, `path`, or `notebook_path`. Duplicates are kept (the count is the activity signal). Non-absolute values are ignored. Task 2 consumes it.

- [ ] **Step 1: Write the fixture**

```jsonl
{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-p","cwd":"/Users/test"}
{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-p","cwd":"/Users/test","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1,"output_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Edit","input":{"file_path":"/Users/test/proj/a.js"}},{"type":"tool_use","name":"Read","input":{"file_path":"/Users/test/proj/a.js"}},{"type":"tool_use","name":"Read","input":{"path":"/Users/test/other/b.md"}},{"type":"tool_use","name":"Bash","input":{"command":"ls"}},{"type":"tool_use","name":"Read","input":{"file_path":"relative/skip.js"}}]}}
```

- [ ] **Step 2: Write the failing test — append to `server/parsers/sessions.test.js`**

```js
test('captures absolute file paths from tool_use inputs, keeping duplicates', async () => {
  const file = path.join(__dirname, '__fixtures__', 'paths-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.filePaths).toEqual([
    '/Users/test/proj/a.js',
    '/Users/test/proj/a.js',
    '/Users/test/other/b.md',
  ]);
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npx jest server/parsers/sessions.test.js`
Expected: FAIL — `session.filePaths` is undefined.

- [ ] **Step 4: Modify `server/parsers/sessions.js`**

Read the file first. Add an accumulator beside `models`/`tools`:

```js
  const filePaths = [];
```

Inside the existing `if (msg && Array.isArray(msg.content))` loop, in the same `tool_use` branch that counts tools, add:

```js
        if (block && block.type === 'tool_use' && block.input) {
          for (const key of ['file_path', 'path', 'notebook_path']) {
            const v = block.input[key];
            if (typeof v === 'string' && v.startsWith('/')) filePaths.push(v);
          }
        }
```

Add `filePaths,` to the returned object.

- [ ] **Step 5: Run the full backend suite**

Run: `npx jest`
Expected: PASS — new test passes, no existing suite regresses.

- [ ] **Step 6: Commit**

```bash
git add server/parsers/sessions.js server/parsers/sessions.test.js server/parsers/__fixtures__/paths-session.jsonl
git commit -m "feat: capture touched file paths from tool_use inputs"
```

---

### Task 2: Project root discovery

**Files:**
- Create: `server/projects/discover.js`
- Test: `server/projects/discover.test.js`

**Interfaces:**
- Consumes: `filePaths` from Task 1.
- Produces:
  - `PROJECT_MARKERS` (array of manifest filenames), `EXCLUDE_FRAGMENTS` (array of path fragments to ignore).
  - `isExcluded(p): boolean` — true if the path contains any exclude fragment.
  - `rootFor(filePath, homeDir): string|null` — walks up at most 10 levels; returns the first ancestor containing `.git` (preferred — it is the repo root and collapses nested manifests); otherwise the **nearest** ancestor containing a manifest marker or a `*.xcodeproj`; stops at `homeDir` or `/`; returns null if nothing matches.
  - `clearRootCache()` — clears the directory memo (tests with fresh tmp trees must call it).
  - `discoverProjects(sessions, homeDir): [{ root, edits }]` — groups every non-excluded `filePath` across sessions by `rootFor`, counts occurrences as `edits`, sorted by `edits` descending.
  Task 4 consumes `discoverProjects`.

- [ ] **Step 1: Write the failing tests**

```js
// server/projects/discover.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rootFor, discoverProjects, isExcluded, clearRootCache } = require('./discover');

// rootFor memoises by directory; each test builds a fresh tmp tree.
beforeEach(() => clearRootCache());

function tmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'disc-home-'));
}

test('rootFor prefers .git over a nested manifest, collapsing subprojects', () => {
  const home = tmpHome();
  const repo = path.join(home, 'repo');
  const sub = path.join(repo, 'frontend');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), '{}');
  fs.writeFileSync(path.join(sub, 'package.json'), '{}');

  // a file inside the sub-package still resolves to the OUTER repo root
  expect(rootFor(path.join(sub, 'src', 'a.js'), home)).toBe(repo);
});

test('rootFor finds a .git-only directory with no manifest', () => {
  const home = tmpHome();
  const repo = path.join(home, 'swiftapp');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'Sources'), { recursive: true });
  expect(rootFor(path.join(repo, 'Sources', 'main.swift'), home)).toBe(repo);
});

test('rootFor falls back to the nearest manifest when there is no .git', () => {
  const home = tmpHome();
  const proj = path.join(home, 'plain');
  fs.mkdirSync(path.join(proj, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(proj, 'pubspec.yaml'), '');
  expect(rootFor(path.join(proj, 'lib', 'x.dart'), home)).toBe(proj);
});

test('rootFor returns null when nothing matches and never escapes home', () => {
  const home = tmpHome();
  const loose = path.join(home, 'notes');
  fs.mkdirSync(loose, { recursive: true });
  expect(rootFor(path.join(loose, 'a.txt'), home)).toBeNull();
});

test('isExcluded rejects tmp scratchpads and the claude home', () => {
  expect(isExcluded('/private/tmp/x/scratchpad/a.md')).toBe(true);
  expect(isExcluded('/Users/x/.claude/plugins/cache/y/z.md')).toBe(true);
  expect(isExcluded('/Users/x/repo/node_modules/p/i.js')).toBe(true);
  expect(isExcluded('/Users/x/repo/src/a.js')).toBe(false);
});

test('discoverProjects groups by root, counts edits, sorts desc, drops excluded', () => {
  const home = tmpHome();
  const a = path.join(home, 'a');
  const b = path.join(home, 'b');
  fs.mkdirSync(path.join(a, '.git'), { recursive: true });
  fs.mkdirSync(path.join(b, '.git'), { recursive: true });

  const sessions = [
    { filePaths: [path.join(a, 'x.js'), path.join(a, 'y.js'), '/private/tmp/s/scratchpad/n.md'] },
    { filePaths: [path.join(a, 'x.js'), path.join(b, 'z.js')] },
  ];
  expect(discoverProjects(sessions, home)).toEqual([
    { root: a, edits: 3 },
    { root: b, edits: 1 },
  ]);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest server/projects/discover.test.js`
Expected: FAIL — `Cannot find module './discover'`

- [ ] **Step 3: Write `server/projects/discover.js`**

```js
const fs = require('fs');
const path = require('path');

const PROJECT_MARKERS = [
  'package.json', 'build.gradle', 'build.gradle.kts', 'pubspec.yaml',
  'go.mod', 'Cargo.toml', 'requirements.txt', 'pyproject.toml', 'Package.swift',
];

// Without these, tmp scratchpads and the plugin cache surface as "projects".
const EXCLUDE_FRAGMENTS = ['/tmp/', '/private/tmp/', '/.claude/', '/node_modules/', '/.git/'];

function isExcluded(p) {
  return EXCLUDE_FRAGMENTS.some((frag) => p.includes(frag));
}

function hasGit(dir) {
  try {
    return fs.statSync(path.join(dir, '.git')).isDirectory();
  } catch (err) {
    return false;
  }
}

function hasManifest(dir) {
  for (const m of PROJECT_MARKERS) {
    try {
      if (fs.existsSync(path.join(dir, m))) return true;
    } catch (err) {
      /* unreadable */
    }
  }
  try {
    return fs.readdirSync(dir).some((f) => f.endsWith('.xcodeproj'));
  } catch (err) {
    return false;
  }
}

// Memoised by directory. rootFor is called once per touched path per project
// (~1000 paths x ~5 projects on a real history), and each miss does up to 10
// levels of statSync. Without this the route takes seconds. Paths in a project
// share directories, so the hit rate is very high. Cleared by clearRootCache()
// so tests using fresh tmp dirs can't see stale entries.
const rootCache = new Map();

function clearRootCache() {
  rootCache.clear();
}

function rootFor(filePath, homeDir) {
  let dir;
  try {
    dir = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory() ? filePath : path.dirname(filePath);
  } catch (err) {
    dir = path.dirname(filePath);
  }

  const cacheKey = `${homeDir}::${dir}`;
  if (rootCache.has(cacheKey)) return rootCache.get(cacheKey);
  const resolved = resolveRoot(dir, homeDir);
  rootCache.set(cacheKey, resolved);
  return resolved;
}

function resolveRoot(startDir, homeDir) {
  let dir = startDir;
  let manifestHit = null;
  for (let i = 0; i < 10; i++) {
    if (!dir || dir === '/' || dir === homeDir) break;
    // .git wins: it is the repo root, so nested manifests collapse into it.
    if (hasGit(dir)) return dir;
    if (manifestHit === null && hasManifest(dir)) manifestHit = dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return manifestHit;
}

function discoverProjects(sessions, homeDir) {
  const counts = new Map();
  for (const s of sessions) {
    for (const p of s.filePaths || []) {
      if (isExcluded(p)) continue;
      const root = rootFor(p, homeDir);
      if (!root) continue;
      counts.set(root, (counts.get(root) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([root, edits]) => ({ root, edits }))
    .sort((a, b) => b.edits - a.edits);
}

module.exports = { PROJECT_MARKERS, EXCLUDE_FRAGMENTS, isExcluded, rootFor, discoverProjects, clearRootCache };
```

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest server/projects/discover.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/projects/
git commit -m "feat: discover project roots from touched file paths (.git-first)"
```

---

### Task 3: Stack detection and preview kind

**Files:**
- Create: `server/projects/stack.js`
- Test: `server/projects/stack.test.js`

**Interfaces:**
- Produces:
  - `detectStack(root): string[]` — up to 4 short labels derived from marker files in `root`, in this precedence: `*.xcodeproj` → `['SwiftUI','iOS']`; `build.gradle`/`build.gradle.kts` → `['Kotlin','Compose']`; `pubspec.yaml` → `['Flutter','Dart']`; `Package.swift` (no xcodeproj) → `['Swift']`; `go.mod` → `['Go']`; `Cargo.toml` → `['Rust']`; `requirements.txt`/`pyproject.toml` → `['Python']`; `package.json` → `['Node']` plus `'React'` if `react` appears in its `dependencies`, plus `'Vite'` if `vite` appears in `devDependencies`. A root with no markers (e.g. `.git`-only) returns `[]`.
  - `previewKind(stack): 'map'|'chart'|'list'|'grid'|'bar'` — `'map'` if the stack includes `iOS` or `Compose`; `'chart'` if it includes `React`; `'list'` if it includes `Flutter`; `'bar'` if it includes `Swift` and not `iOS`; else `'grid'`. Task 5 (screen) uses this to pick the stylised preview.
  Task 4 consumes both.
- **Privacy note:** `package.json` is parsed for dependency *names* only. Never read source files.

- [ ] **Step 1: Write the failing tests**

```js
// server/projects/stack.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { detectStack, previewKind } = require('./stack');

function dir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'stack-'));
}

test('detects an Xcode project as SwiftUI/iOS', () => {
  const d = dir();
  fs.mkdirSync(path.join(d, 'App.xcodeproj'));
  expect(detectStack(d)).toEqual(['SwiftUI', 'iOS']);
});

test('detects gradle as Kotlin/Compose and flutter as Flutter/Dart', () => {
  const g = dir();
  fs.writeFileSync(path.join(g, 'build.gradle.kts'), '');
  expect(detectStack(g)).toEqual(['Kotlin', 'Compose']);

  const f = dir();
  fs.writeFileSync(path.join(f, 'pubspec.yaml'), '');
  expect(detectStack(f)).toEqual(['Flutter', 'Dart']);
});

test('detects a node project and reads react/vite from package.json deps', () => {
  const d = dir();
  fs.writeFileSync(
    path.join(d, 'package.json'),
    JSON.stringify({ dependencies: { react: '19' }, devDependencies: { vite: '8' } })
  );
  expect(detectStack(d)).toEqual(['Node', 'React', 'Vite']);
});

test('a node project with a corrupt package.json still reports Node', () => {
  const d = dir();
  fs.writeFileSync(path.join(d, 'package.json'), 'not json{');
  expect(detectStack(d)).toEqual(['Node']);
});

test('a marker-less root returns an empty stack', () => {
  expect(detectStack(dir())).toEqual([]);
});

test('previewKind maps stacks to preview types', () => {
  expect(previewKind(['SwiftUI', 'iOS'])).toBe('map');
  expect(previewKind(['Kotlin', 'Compose'])).toBe('map');
  expect(previewKind(['Node', 'React'])).toBe('chart');
  expect(previewKind(['Flutter', 'Dart'])).toBe('list');
  expect(previewKind(['Swift'])).toBe('bar');
  expect(previewKind([])).toBe('grid');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest server/projects/stack.test.js`
Expected: FAIL — `Cannot find module './stack'`

- [ ] **Step 3: Write `server/projects/stack.js`**

```js
const fs = require('fs');
const path = require('path');

function exists(root, f) {
  try {
    return fs.existsSync(path.join(root, f));
  } catch (err) {
    return false;
  }
}

function hasXcode(root) {
  try {
    return fs.readdirSync(root).some((f) => f.endsWith('.xcodeproj'));
  } catch (err) {
    return false;
  }
}

// package.json is read for dependency NAMES only — never source code.
function nodeStack(root) {
  const out = ['Node'];
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const deps = pkg.dependencies || {};
    const dev = pkg.devDependencies || {};
    if (deps.react || dev.react) out.push('React');
    if (deps.vite || dev.vite) out.push('Vite');
  } catch (err) {
    /* corrupt package.json — still a Node project */
  }
  return out;
}

function detectStack(root) {
  if (hasXcode(root)) return ['SwiftUI', 'iOS'];
  if (exists(root, 'build.gradle') || exists(root, 'build.gradle.kts')) return ['Kotlin', 'Compose'];
  if (exists(root, 'pubspec.yaml')) return ['Flutter', 'Dart'];
  if (exists(root, 'Package.swift')) return ['Swift'];
  if (exists(root, 'go.mod')) return ['Go'];
  if (exists(root, 'Cargo.toml')) return ['Rust'];
  if (exists(root, 'requirements.txt') || exists(root, 'pyproject.toml')) return ['Python'];
  if (exists(root, 'package.json')) return nodeStack(root);
  return [];
}

function previewKind(stack) {
  const s = stack || [];
  if (s.includes('iOS') || s.includes('Compose')) return 'map';
  if (s.includes('React')) return 'chart';
  if (s.includes('Flutter')) return 'list';
  if (s.includes('Swift')) return 'bar';
  return 'grid';
}

module.exports = { detectStack, previewKind };
```

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest server/projects/stack.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/projects/stack.js server/projects/stack.test.js
git commit -m "feat: detect project stack from marker files and map to a preview kind"
```

---

### Task 4: Rewrite `/api/projects` and add the status override

**Files:**
- Create: `server/routes/projects.js`
- Modify: `server/index.js` — mount the router
- Test: `server/routes/projects.test.js`

**Interfaces:**
- Consumes: `parseAllSessionsCached`, `discoverProjects` (Task 2), `detectStack`/`previewKind` (Task 3), `costForModels` (Phase B), `readState`/`writeState`, `isFeatureEnabled`, `CLAUDE_PROJECTS`.
- Produces:
  - `GET /api/projects` → `{ enabled, projects: [{ id, name, root, edits, stack, preview, sessions, tokens, cost, lastActiveAt, status, statusSource }] }`.
    - `id` = the root path (stable). `name` = its basename. `edits` = touched-file count.
    - `sessions`/`tokens`/`cost` are summed over sessions that touched that root.
    - `status` ∈ `shipped|prep|building|reference`. Default from recency: active in ≤7 days → `building`; ≤30 → `prep`; else `reference`. A manual override wins and sets `statusSource:'manual'` (otherwise `'auto'`).
    - Feature key `projects`; when off return `{ enabled:false, projects: [] }` and do NO scanning.
  - `POST /api/projects/override` body `{ id, status }` — validates `status` against the allowed set (400 otherwise), persists to `project-status.json` in the app state dir, returns the fresh payload.
  Task 6 (screen) consumes this exact shape.

- [ ] **Step 1: Write the failing test**

```js
// server/routes/projects.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
let repo;

beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));

  // a real-looking project the session touched
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'myrepo-'));
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));

  const proj = path.join(home, 'projects', '-Users-test');
  fs.mkdirSync(proj, { recursive: true });
  fs.writeFileSync(
    path.join(proj, 's.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"s1","cwd":"/Users/test"}',
      JSON.stringify({
        type: 'assistant', timestamp: '2026-07-01T10:00:05.000Z', sessionId: 's1', cwd: '/Users/test',
        message: {
          model: 'claude-sonnet-5',
          usage: { input_tokens: 1000000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
          content: [{ type: 'tool_use', name: 'Edit', input: { file_path: path.join(repo, 'src', 'a.js') } }],
        },
      }),
    ].join('\n')
  );

  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  const cj = path.join(home, 'cj.json');
  fs.writeFileSync(cj, JSON.stringify({ skillUsage: {}, pluginUsage: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = cj;
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/projects discovers the touched repo with stack, edits and cost', async () => {
  const res = await request(app).get('/api/projects');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  const p = res.body.projects.find((x) => x.root === repo);
  expect(p).toBeTruthy();
  expect(p.name).toBe(path.basename(repo));
  expect(p.edits).toBe(1);
  expect(p.stack).toEqual(['Node', 'React']);
  expect(p.preview).toBe('chart');
  expect(p.sessions).toBe(1);
  expect(p.cost).toBeCloseTo(3, 5); // 1M sonnet-5 input @ $3/1M
  expect(p.statusSource).toBe('auto');
});

test('POST /api/projects/override pins a manual status and persists it', async () => {
  const res = await request(app).post('/api/projects/override').send({ id: repo, status: 'shipped' });
  expect(res.status).toBe(200);
  const p = res.body.projects.find((x) => x.root === repo);
  expect(p.status).toBe('shipped');
  expect(p.statusSource).toBe('manual');

  const again = await request(app).get('/api/projects');
  expect(again.body.projects.find((x) => x.root === repo).status).toBe('shipped');
});

test('POST /api/projects/override rejects an unknown status', async () => {
  const res = await request(app).post('/api/projects/override').send({ id: repo, status: 'bogus' });
  expect(res.status).toBe(400);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest server/routes/projects.test.js`
Expected: FAIL — the current `/api/projects` returns an array, not `{enabled, projects}`.

- [ ] **Step 3: Write `server/routes/projects.js`**

```js
const os = require('os');
const path = require('path');
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { discoverProjects, rootFor, isExcluded, clearRootCache } = require('../projects/discover');
const { detectStack, previewKind } = require('../projects/stack');
const { costForModels } = require('../data/pricing');
const { readState, writeState } = require('../state/store');
const { isFeatureEnabled } = require('../state/config');
const { CLAUDE_PROJECTS } = require('../lib/paths');

const router = express.Router();
const STATUSES = ['shipped', 'prep', 'building', 'reference'];

function emptyPayload() {
  return { enabled: false, projects: [] };
}

function autoStatus(lastActiveAt, now) {
  if (!lastActiveAt) return 'reference';
  const days = (now - new Date(lastActiveAt).getTime()) / 86400000;
  if (days <= 7) return 'building';
  if (days <= 30) return 'prep';
  return 'reference';
}

function mergeModels(target, models) {
  for (const [id, t] of Object.entries(models || {})) {
    const m = target[id] || (target[id] = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });
    m.input += t.input || 0;
    m.output += t.output || 0;
    m.cacheCreation += t.cacheCreation || 0;
    m.cacheRead += t.cacheRead || 0;
  }
}

async function build() {
  const home = os.homedir();
  // Clear the directory memo once per request. The memo's value is WITHIN a
  // single build (~1000 touched paths collapse to a handful of roots), so
  // clearing per request keeps the speed-up while preventing a stale answer
  // for a repo that was `git init`'d after the server started.
  clearRootCache();
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const discovered = discoverProjects(sessions, home);
  const overrides = readState('project-status.json', {});
  const now = Date.now();

  const projects = discovered.map(({ root, edits }) => {
    // roll up only the sessions that touched this root
    let sessionCount = 0;
    let tokens = 0;
    let lastActiveAt = null;
    const models = {};

    for (const s of sessions) {
      const touched = (s.filePaths || []).some((p) => !isExcluded(p) && rootFor(p, home) === root);
      if (!touched) continue;
      sessionCount += 1;
      const t = s.tokens || {};
      tokens += (t.input || 0) + (t.output || 0) + (t.cacheCreation || 0) + (t.cacheRead || 0);
      mergeModels(models, s.models);
      if (s.endTime && (!lastActiveAt || s.endTime > lastActiveAt)) lastActiveAt = s.endTime;
    }

    const stack = detectStack(root);
    const override = overrides[root];
    return {
      id: root,
      name: path.basename(root),
      root,
      edits,
      stack,
      preview: previewKind(stack),
      sessions: sessionCount,
      tokens,
      cost: costForModels(models),
      lastActiveAt,
      status: override || autoStatus(lastActiveAt, now),
      statusSource: override ? 'manual' : 'auto',
    };
  });

  return { enabled: true, projects };
}

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('projects')) return res.json(emptyPayload());
  res.json(await build());
});

router.post('/override', async (req, res) => {
  if (!isFeatureEnabled('projects')) return res.json(emptyPayload());
  const { id, status } = req.body || {};
  if (!id) return res.status(400).json({ error: 'id required' });
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'unknown status' });

  const overrides = readState('project-status.json', {});
  overrides[id] = status;
  writeState('project-status.json', overrides);
  res.json(await build());
});

module.exports = router;
```

- [ ] **Step 4: Mount it in `server/index.js`**

Read the file first. The existing `apiRouter` mounted at `/api` already defines a `GET /projects`, which would shadow this router — so the new mount must come **before** `app.use('/api', apiRouter)`.

Add beside the other router requires:

```js
const projectsRouter = require('./routes/projects');
```

Add immediately **after** `app.use(express.json());` and **before** `app.use('/api', apiRouter);`:

```js
app.use('/api/projects', projectsRouter);
```

- [ ] **Step 5: Remove the superseded route from `server/routes/api.js`**

Read `server/routes/api.js` and delete its entire `router.get('/projects', ...)` handler — the new router owns that path now. Leave `/summary`, `/skills`, and `/timeline` untouched.

Then update `server/routes/api.test.js`: delete the test named `GET /api/projects returns per-project aggregates` (its contract is replaced by `server/routes/projects.test.js`). Change nothing else in that file.

- [ ] **Step 6: Run the full backend suite**

Run: `npx jest`
Expected: PASS (all suites)

- [ ] **Step 7: Commit**

```bash
git add server/routes/projects.js server/routes/projects.test.js server/index.js server/routes/api.js server/routes/api.test.js
git commit -m "feat: rewrite /api/projects on touched-file discovery with status override"
```

---

### Task 5: Projects stylesheet

**Files:**
- Modify: `frontend/src/styles/atlas.css` — append the PROJECTS block

**Interfaces:**
- Produces the classes Task 6 uses: `.pgrid`, `.pcard`, `.shots`, `.shot`, `.fx-map`, `.fx-bar`, `.fx-chart`, `.fx-list`, `.fx-grid`, `.pbody`, `.picon`, `.stack`, `.chip`, `.pbar`, `.pmeta`, `.status`, `.s-ship`, `.s-prep`, `.s-build`, `.s-ref`, `.agtag`.

**Note on testing:** CSS is not unit-tested (jsdom does not apply stylesheets) — a passing `vite build` plus Task 7's live check is the verification. Do not add an assertion-free test.

- [ ] **Step 1: Copy the PROJECTS CSS from the prototype**

Open `docs/design/atlas-prototype.html`. Copy its entire `/* ============ PROJECTS ============ */` block **verbatim** — from `.pgrid{...}` through the `.agtag .d{...}` rule — and append it to `frontend/src/styles/atlas.css`. Do not copy the SKILLS or SETTINGS blocks. Do not modify any value.

- [ ] **Step 2: Verify the build**

Run: `cd frontend && npx vite build`
Expected: succeeds, no CSS errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/styles/atlas.css
git commit -m "feat: add Atlas projects stylesheet"
```

---

### Task 6: Projects screen

**Files:**
- Modify: `frontend/src/api.js` — add `fetchProjects`, `saveProjectStatus`
- Modify: `frontend/src/screens/Projects.jsx` — replace the stub
- Create: `frontend/src/screens/Projects.test.jsx`

**Interfaces:**
- Consumes: `fetchProjects()` / `saveProjectStatus(body)`; the `/api/projects` shape from Task 4; the CSS from Task 5.
- Produces: default export `Projects`.

- [ ] **Step 1: Add the API client functions to `frontend/src/api.js`**

Append (reusing the existing `getJson`/`BASE`):

```js
export function fetchProjects() {
  return getJson(`${BASE}/projects`);
}

export async function saveProjectStatus(body) {
  const res = await fetch(`${BASE}/projects/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('status update failed');
  return res.json();
}
```

- [ ] **Step 2: Write the failing test**

```jsx
// frontend/src/screens/Projects.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Projects from './Projects';

const DATA = {
  enabled: true,
  projects: [
    {
      id: '/Users/x/KidDrop', name: 'KidDrop', root: '/Users/x/KidDrop', edits: 571,
      stack: ['SwiftUI', 'iOS'], preview: 'map', sessions: 4, tokens: 1200000,
      cost: 12.5, lastActiveAt: '2026-07-16T10:00:00.000Z', status: 'building', statusSource: 'auto',
    },
    {
      id: '/Users/x/ClaudeMeter', name: 'ClaudeMeter', root: '/Users/x/ClaudeMeter', edits: 66,
      stack: [], preview: 'grid', sessions: 1, tokens: 5000,
      cost: 0.2, lastActiveAt: '2026-01-01T10:00:00.000Z', status: 'shipped', statusSource: 'manual',
    },
  ],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders a card per project with name, stack and edit count', async () => {
  mock(DATA);
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument());
  expect(screen.getByText('KidDrop')).toBeInTheDocument();
  expect(screen.getByText('ClaudeMeter')).toBeInTheDocument();
  expect(screen.getByText('SwiftUI')).toBeInTheDocument();
  expect(screen.getByText(/571/)).toBeInTheDocument();
});

test('shows an empty state when nothing was discovered', async () => {
  mock({ enabled: true, projects: [] });
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/No projects discovered yet/i)).toBeInTheDocument());
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false, projects: [] });
  render(<MotionProvider initialLevel="off"><Projects /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Projects.test.jsx`
Expected: FAIL — the stub renders no cards.

- [ ] **Step 4: Replace `frontend/src/screens/Projects.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchProjects, saveProjectStatus } from '../api';
import { useMotionLevel } from '../motion/MotionProvider';

const STATUS_CLASS = { shipped: 's-ship', prep: 's-prep', building: 's-build', reference: 's-ref' };
const STATUS_LABEL = { shipped: '✓ shipped', prep: '◐ prep', building: '● building', reference: '○ reference' };
const NEXT_STATUS = { building: 'prep', prep: 'shipped', shipped: 'reference', reference: 'building' };

const ICON = { map: '📍', chart: '📊', list: '📋', bar: '📟', grid: '🧩' };

function Preview({ kind }) {
  if (kind === 'map') return <div className="fx-map" />;
  if (kind === 'bar') return <div className="fx-bar" />;
  if (kind === 'chart') {
    return (
      <div className="fx-chart">
        {[40, 65, 50, 80, 70, 95].map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}
      </div>
    );
  }
  if (kind === 'list') {
    return (
      <div className="fx-list">
        {[70, 100, 80, 60].map((w, i) => <u key={i} style={{ width: `${w}%` }} />)}
      </div>
    );
  }
  return <div className="fx-grid"><u /><u /><u /><u /></div>;
}

function fmt(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export default function Projects() {
  const [data, setData] = useState(null);
  const { level } = useMotionLevel();
  const animate = level !== 'off';

  useEffect(() => { fetchProjects().then(setData).catch(() => setData(null)); }, []);

  async function cycle(p) {
    try {
      setData(await saveProjectStatus({ id: p.id, status: NEXT_STATUS[p.status] || 'building' }));
    } catch (e) {
      /* leave as-is on failure */
    }
  }

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Portfolio</div>
        <h1>Projects</h1>
        <p>Discovered from the files you've actually worked on. Click a status to change it.</p>
      </div>
    </div>
  );

  if (!data) return <>{head}<p className="mut">Discovering your projects…</p></>;
  if (data.enabled === false) return <>{head}<p className="mut">Projects are turned off in Settings.</p></>;
  if (!data.projects.length) {
    return <>{head}<p className="mut">No projects discovered yet — they appear once an agent edits files in them.</p></>;
  }

  const max = Math.max(...data.projects.map((p) => p.edits), 1);

  return (
    <>
      {head}
      <div className="pgrid">
        {data.projects.map((p) => {
          const card = (
            <>
              <div className="shots"><div className="shot"><div className="bar"><i /><i /><i /></div><Preview kind={p.preview} /></div></div>
              <div className="pbody">
                <div className="top">
                  <div className="picon">{ICON[p.preview] || '🧩'}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3>{p.name}</h3>
                    <div className="path">{p.root.replace(/^\/Users\/[^/]+/, '~')}</div>
                  </div>
                  <button
                    className={`status ${STATUS_CLASS[p.status] || 's-ref'}`}
                    onClick={() => cycle(p)}
                    title={p.statusSource === 'manual' ? 'Set by you — click to change' : 'Auto from recency — click to pin'}
                  >
                    {STATUS_LABEL[p.status] || p.status}
                  </button>
                </div>
                <div className="stack">
                  {p.stack.length
                    ? p.stack.map((s) => <span className="chip" key={s}>{s}</span>)
                    : <span className="chip">unknown stack</span>}
                </div>
                <div className="pbar"><i style={{ width: `${Math.round((p.edits / max) * 100)}%`, background: 'linear-gradient(90deg,var(--teal),var(--amber))' }} /></div>
                <div className="pmeta">
                  <span className="agtag"><span className="d" style={{ background: 'var(--claude)' }} />Claude</span>
                  <span>{p.edits} edits · {fmt(p.tokens)} · ${p.cost.toFixed(2)}</span>
                </div>
              </div>
            </>
          );
          return animate ? (
            <motion.div key={p.id} className="pcard" whileHover={{ y: -4 }}>{card}</motion.div>
          ) : (
            <div key={p.id} className="pcard">{card}</div>
          );
        })}
      </div>
    </>
  );
}
```

- [ ] **Step 5: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS (all suites)

- [ ] **Step 6: Commit**

```bash
git add frontend/src/api.js frontend/src/screens/Projects.jsx frontend/src/screens/Projects.test.jsx
git commit -m "feat: build the Atlas Projects screen on touched-file discovery"
```

---

### Task 7: Full-stack verification

**Files:**
- No new files — verifies Tasks 1–6 against real data.

- [ ] **Step 1: Run both suites**

Run: `npx jest` then `cd frontend && npx vitest run`
Expected: PASS both.

- [ ] **Step 2: Check the API against real data**

Run: `npm run dev`, then
`curl -s http://localhost:4173/api/projects | python3 -m json.tool | head -40`

Confirm the discovered projects are REAL repos (not `$HOME`, not `/tmp`, not `~/.claude`), each with a plausible `stack`, `edits`, and `cost`.

- [ ] **Step 3: Verify the screen in the browser**

Open the Vite URL, press `2`. Confirm:
- One card per real project, with a stylised preview, an icon, the `~`-shortened path, stack chips, an edit-weighted bar, and `edits · tokens · $cost`.
- Clicking a status chip cycles it and **persists across a reload** (written to `~/.claude-dashboard/project-status.json`), and the tooltip then reads "Set by you".
- No horizontal overflow; no console errors.

- [ ] **Step 4: Confirm nothing was written to ~/.claude**

Run: `find ~/.claude -newermt '-10 minutes' -type f | head`
Expected: no files written by the dashboard (the read-only guarantee).

- [ ] **Step 5: Commit the verified state**

```bash
git commit --allow-empty -m "chore: verify Atlas Projects against real Claude data"
```
