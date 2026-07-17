# Atlas Phase D: Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the real Skills screen — a constellation map of skills (sized by use, coloured by family, linked by co-occurrence) plus a ranked "most used" list — backed by real `~/.claude` data, replacing the current stub.

**Architecture:** The session parser already records `filePaths` (Phase C) and per-model/per-tool counts (Phase B); this phase adds a parallel `skills: {id: count}` map captured from `Skill` tool_use blocks. A new `server/skills/` module derives three enrichments from that data: `family` (the plugin prefix before `:`, or `personal`), `usedIn` (project names, reusing Phase C's touched-file `rootFor`/`discoverProjects`), and a co-occurrence `links` graph (skills invoked in the same session). `/api/skills` is rewritten to serve `{enabled, skills, plugins, links}`. On the frontend, a pure `layout.js` computes deterministic node positions/colors/radii from that JSON (family-clustered, no random layout), and `SkillMap.jsx` renders it as **SVG**, not `<canvas>` — matching the precedent set in Phase C's `Preview` component (CSS/DOM mockups instead of canvas), and avoiding jsdom's lack of a real 2D canvas context so the component stays unit-testable.

**Tech Stack:** Express 5 (CommonJS), React 19 (plain JSX), Vitest + Testing Library (frontend), Jest + Supertest (backend). No new dependencies.

## Global Constraints

- Local-only: no network calls, no database, no new npm dependencies. `~/.claude` and `~/.claude.json` are read-only; `~/.claude-dashboard/` (via `readState`/`writeState`) is the only writable path. Skills has no writable state in this phase (no override endpoint — the spec's Skills screen is view-only).
- Plain JSX, CommonJS on the backend — no TypeScript.
- Every route checks its feature toggle first and returns a `{enabled:false, ...empty}` payload when off, matching `board`/`insights`/`projects`.
- CSS values come verbatim from `docs/design/atlas-prototype.html`'s `/* ============ SKILLS ============ */` block. Two small additions are needed because that block styles a `<canvas>` and this plan renders `<svg>` instead (same rationale as Phase C's canvas→CSS `Preview` component); each addition is called out explicitly in its task, using only existing design tokens.
- TDD: write the failing test, watch it fail, implement, watch it pass, commit — every task.
- Verify against real data (`~/.claude`) before the phase is called done, per the pattern established in Phases B and C.

---

### Task 1: Capture per-session skill invocations in the parser

**Files:**
- Modify: `server/parsers/sessions.js`
- Create: `server/parsers/__fixtures__/skills-session.jsonl`
- Modify (test): `server/parsers/sessions.test.js`

**Interfaces:**
- Produces: `session.skills` — `{[skillId: string]: number}`, a count per distinct skill id invoked via the `Skill` tool in that session. Excludes non-`Skill` tool calls (those still count toward `session.tools.Skill`, unchanged).

- [ ] **Step 1: Write the failing test**

Create `server/parsers/__fixtures__/skills-session.jsonl`:

```
{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-k","cwd":"/Users/test/proj"}
{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-k","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1,"output_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Skill","input":{"skill":"superpowers:brainstorming"}},{"type":"tool_use","name":"Bash","input":{}}]}}
{"type":"assistant","timestamp":"2026-07-01T10:01:00.000Z","sessionId":"sess-k","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1,"output_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Skill","input":{"skill":"superpowers:brainstorming"}}]}}
{"type":"assistant","timestamp":"2026-07-01T10:02:00.000Z","sessionId":"sess-k","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1,"output_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Skill","input":{"skill":"init"}}]}}
```

Append to `server/parsers/sessions.test.js`:

```js
test('captures per-skill invocation counts from Skill tool_use blocks', async () => {
  const file = path.join(__dirname, '__fixtures__', 'skills-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.skills).toEqual({ 'superpowers:brainstorming': 2, init: 1 });
  expect(session.tools.Skill).toBe(3);
  expect(session.tools.Bash).toBe(1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/parsers/sessions.test.js -t "captures per-skill invocation counts"`
Expected: FAIL — `session.skills` is `undefined`.

- [ ] **Step 3: Write minimal implementation**

In `server/parsers/sessions.js`, add a `skills` accumulator next to the existing `tools`/`filePaths` ones (line 16-17):

```js
  const tools = {};
  const filePaths = [];
  const skills = {};
```

Inside the existing tool_use loop (currently lines 56-68), add skill counting right after the `tools[block.name]` line:

```js
    if (msg && Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block && block.type === 'tool_use' && block.name) {
          tools[block.name] = (tools[block.name] || 0) + 1;
        }
        if (block && block.type === 'tool_use' && block.name === 'Skill' && block.input && typeof block.input.skill === 'string') {
          skills[block.input.skill] = (skills[block.input.skill] || 0) + 1;
        }
        if (block && block.type === 'tool_use' && block.input) {
          for (const key of ['file_path', 'path', 'notebook_path']) {
            const v = block.input[key];
            if (typeof v === 'string' && v.startsWith('/')) filePaths.push(v);
          }
        }
      }
    }
```

Add `skills` to the returned object (currently lines 74-86):

```js
  return {
    sessionId,
    projectDir,
    filePath,
    startTime,
    endTime,
    durationMs: startTime && endTime ? new Date(endTime) - new Date(startTime) : 0,
    messageCount,
    tokens,
    models,
    tools,
    filePaths,
    skills,
  };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/parsers/sessions.test.js`
Expected: PASS (all tests in the file, including the new one).

- [ ] **Step 5: Commit**

```bash
git add server/parsers/sessions.js server/parsers/__fixtures__/skills-session.jsonl server/parsers/sessions.test.js
git commit -m "feat: capture per-skill invocation counts in the session parser"
```

---

### Task 2: Skill family derivation

**Files:**
- Create: `server/skills/family.js`
- Create: `server/skills/family.test.js`

**Interfaces:**
- Produces: `familyFor(id: string): string` — returns the substring before the first `:`, or `'personal'` if the id has no `:`.

- [ ] **Step 1: Write the failing test**

Create `server/skills/family.test.js`:

```js
const { familyFor } = require('./family');

test('familyFor returns the plugin prefix before the colon', () => {
  expect(familyFor('superpowers:brainstorming')).toBe('superpowers');
  expect(familyFor('anthropic-skills:pptx')).toBe('anthropic-skills');
});

test('familyFor falls back to personal for ids with no colon', () => {
  expect(familyFor('init')).toBe('personal');
  expect(familyFor('artifact-design')).toBe('personal');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/skills/family.test.js`
Expected: FAIL — cannot find module `./family`.

- [ ] **Step 3: Write minimal implementation**

Create `server/skills/family.js`:

```js
function familyFor(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? 'personal' : id.slice(0, idx);
}

module.exports = { familyFor };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest server/skills/family.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/skills/family.js server/skills/family.test.js
git commit -m "feat: derive skill family from id prefix"
```

---

### Task 3: Skill co-occurrence links and used-in enrichment

**Files:**
- Create: `server/skills/enrich.js`
- Create: `server/skills/enrich.test.js`

**Interfaces:**
- Consumes: `session.skills` and `session.filePaths` (Task 1); `familyFor` (Task 2); `discoverProjects`, `rootFor`, `isExcluded` from `server/projects/discover.js` (Phase C, unchanged).
- Produces:
  - `buildSkillLinks(sessions, maxEdges = 40): Array<{source: string, target: string, weight: number}>` — one weight increment per session where both skills were invoked, sorted by weight desc, capped at `maxEdges`.
  - `attachEnrichment(catalog, sessions, homeDir): Array<catalogEntry & {family: string, usedIn: string[]}>` — `usedIn` is the sorted, deduped list of project **names** (via `path.basename(root)`) for roots the skill's sessions actually touched.

- [ ] **Step 1: Write the failing test**

Create `server/skills/enrich.test.js`:

```js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { clearRootCache } = require('../projects/discover');
const { buildSkillLinks, attachEnrichment } = require('./enrich');

beforeEach(() => clearRootCache());

function tmpHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'skills-home-'));
}

test('buildSkillLinks counts one co-occurrence per session, sorted by weight desc', () => {
  const sessions = [
    { skills: { a: 1, b: 2 } },
    { skills: { a: 3, b: 1, c: 1 } },
    { skills: { c: 1 } },
  ];
  expect(buildSkillLinks(sessions)).toEqual([
    { source: 'a', target: 'b', weight: 2 },
    { source: 'a', target: 'c', weight: 1 },
    { source: 'b', target: 'c', weight: 1 },
  ]);
});

test('buildSkillLinks caps output at maxEdges', () => {
  const sessions = [{ skills: { a: 1, b: 1, c: 1, d: 1 } }]; // 6 pairs
  expect(buildSkillLinks(sessions, 2)).toHaveLength(2);
});

test('attachEnrichment adds family and usedIn from touched-project roots', () => {
  const home = tmpHome();
  const repo = path.join(home, 'repo');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });

  const sessions = [
    { skills: { 'superpowers:brainstorming': 2 }, filePaths: [path.join(repo, 'a.js')] },
    { skills: { 'superpowers:brainstorming': 1 }, filePaths: [] },
  ];
  const catalog = [
    { id: 'superpowers:brainstorming', usageCount: 3 },
    { id: 'init', usageCount: 0 },
  ];

  const enriched = attachEnrichment(catalog, sessions, home);
  const brainstorming = enriched.find((e) => e.id === 'superpowers:brainstorming');
  expect(brainstorming.family).toBe('superpowers');
  expect(brainstorming.usedIn).toEqual(['repo']);

  const init = enriched.find((e) => e.id === 'init');
  expect(init.family).toBe('personal');
  expect(init.usedIn).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/skills/enrich.test.js`
Expected: FAIL — cannot find module `./enrich`.

- [ ] **Step 3: Write minimal implementation**

Create `server/skills/enrich.js`:

```js
const path = require('path');
const { discoverProjects, rootFor, isExcluded } = require('../projects/discover');
const { familyFor } = require('./family');

function buildSkillLinks(sessions, maxEdges = 40) {
  const weights = new Map();
  for (const s of sessions) {
    const ids = Object.keys(s.skills || {}).sort();
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]} ${ids[j]}`;
        weights.set(key, (weights.get(key) || 0) + 1);
      }
    }
  }
  return Array.from(weights.entries())
    .map(([key, weight]) => {
      const [source, target] = key.split(' ');
      return { source, target, weight };
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxEdges);
}

function attachEnrichment(catalog, sessions, homeDir) {
  const discovered = new Set(discoverProjects(sessions, homeDir).map((p) => p.root));
  const usedIn = new Map();

  for (const s of sessions) {
    const skillIds = Object.keys(s.skills || {});
    if (!skillIds.length) continue;

    const roots = new Set();
    for (const p of s.filePaths || []) {
      if (isExcluded(p)) continue;
      const root = rootFor(p, homeDir);
      if (root && discovered.has(root)) roots.add(root);
    }
    if (!roots.size) continue;

    for (const id of skillIds) {
      if (!usedIn.has(id)) usedIn.set(id, new Set());
      for (const root of roots) usedIn.get(id).add(root);
    }
  }

  return catalog.map((entry) => ({
    ...entry,
    family: familyFor(entry.id),
    usedIn: Array.from(usedIn.get(entry.id) || []).map((root) => path.basename(root)).sort(),
  }));
}

module.exports = { buildSkillLinks, attachEnrichment };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/skills/enrich.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/skills/enrich.js server/skills/enrich.test.js
git commit -m "feat: build skill co-occurrence links and used-in project attribution"
```

---

### Task 4: Add the `skills` feature toggle

**Files:**
- Modify: `server/state/config.js`
- Modify (test): `server/state/config.test.js`

**Interfaces:**
- Produces: `DEFAULT_CONFIG.features.skills = true`, checked via existing `isFeatureEnabled('skills')`.

- [ ] **Step 1: Write the failing test**

In `server/state/config.test.js`, extend the first test (currently lines 12-17):

```js
test('loadConfig returns defaults with all features on', () => {
  const { loadConfig } = require('./config');
  const cfg = loadConfig();
  expect(cfg.features.board).toBe(true);
  expect(cfg.features.skills).toBe(true);
  expect(cfg.motion).toBe('full');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/state/config.test.js`
Expected: FAIL — `cfg.features.skills` is `undefined`.

- [ ] **Step 3: Write minimal implementation**

In `server/state/config.js`, add `skills: true` to `DEFAULT_CONFIG.features` (currently lines 4-13):

```js
const DEFAULT_CONFIG = {
  features: {
    board: true,
    insights: true,
    projects: true,
    skills: true,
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/state/config.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/state/config.js server/state/config.test.js
git commit -m "feat: add skills feature toggle"
```

---

### Task 5: Rewrite `/api/skills` with enrichment, links, and the feature gate

**Files:**
- Modify: `server/routes/api.js`
- Modify (test): `server/routes/api.test.js`

**Interfaces:**
- Consumes: `attachEnrichment`, `buildSkillLinks` (Task 3); `clearRootCache` from `server/projects/discover.js`; `isFeatureEnabled` from `server/state/config.js`; `parseAllSessionsCached` from `server/parsers/sessionsCached.js` (existing); `CLAUDE_PROJECTS` from `server/lib/paths.js` (existing).
- Produces: `GET /api/skills` → `{enabled: boolean, skills: Array, plugins: Array, links: Array}`. When disabled: `{enabled: false, skills: [], plugins: [], links: []}`.

- [ ] **Step 1: Write the failing test**

In `server/routes/api.test.js`, add `process.env.DASHBOARD_STATE_OVERRIDE` to the existing `beforeAll`/`afterAll` (currently lines 8-38) so the feature toggle has somewhere to persist:

```js
  process.env.CLAUDE_HOME_OVERRIDE = claudeHome;
  process.env.CLAUDE_JSON_OVERRIDE = path.join(claudeHome, '..', 'claude.json');
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));

  jest.resetModules();
  app = require('../index');
});

afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});
```

Replace the existing `/api/skills` test (currently lines 51-55) with:

```js
test('GET /api/skills returns enriched skill and plugin catalogs', async () => {
  const res = await request(app).get('/api/skills');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  const skill = res.body.skills.find((s) => s.id === 'my-skill');
  expect(skill).toBeTruthy();
  expect(skill.family).toBe('personal');
  expect(Array.isArray(skill.usedIn)).toBe(true);
  expect(Array.isArray(res.body.links)).toBe(true);
});

test('GET /api/skills returns an empty payload when the feature is off', async () => {
  await request(app).post('/api/config').send({ features: { skills: false } });
  try {
    const res = await request(app).get('/api/skills');
    expect(res.body).toEqual({ enabled: false, skills: [], plugins: [], links: [] });
  } finally {
    await request(app).post('/api/config').send({ features: { skills: true } });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest server/routes/api.test.js -t "GET /api/skills"`
Expected: FAIL — `skill.family` is `undefined`, and the disabled-feature test gets a 200 with the old unfiltered payload (no `enabled` gate exists yet).

- [ ] **Step 3: Write minimal implementation**

In `server/routes/api.js`, add imports (after the existing requires, currently lines 1-11):

```js
const os = require('os');
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { loadClaudeJson } = require('../parsers/claudeJson');
const { loadInstalledPlugins } = require('../parsers/installedPlugins');
const { buildSkillCatalog } = require('../parsers/skillCatalog');
const { buildPluginCatalog } = require('../parsers/pluginCatalog');
const { buildSkillLinks, attachEnrichment } = require('../skills/enrich');
const { clearRootCache } = require('../projects/discover');
const { isFeatureEnabled } = require('../state/config');
const {
  computeSummary, filterSince, computeStreak, mascotState,
  xpFor, levelFor, xpForLevel, computeProjects, computeAchievements, computeWrapped,
} = require('../aggregate');
const { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH, INSTALLED_PLUGINS_PATH } = require('../lib/paths');
```

Replace the `/skills` handler (currently lines 43-50):

```js
router.get('/skills', async (req, res) => {
  if (!isFeatureEnabled('skills')) return res.json({ enabled: false, skills: [], plugins: [], links: [] });

  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const installedPlugins = loadInstalledPlugins(INSTALLED_PLUGINS_PATH);
  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  clearRootCache();
  const catalog = buildSkillCatalog(CLAUDE_HOME, installedPlugins, claudeJson.skillUsage || {});

  res.json({
    enabled: true,
    skills: attachEnrichment(catalog, sessions, os.homedir()),
    plugins: buildPluginCatalog(claudeJson.pluginUsage || {}, installedPlugins),
    links: buildSkillLinks(sessions),
  });
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest server/routes/api.test.js`
Expected: PASS (all tests in the file).

- [ ] **Step 5: Commit**

```bash
git add server/routes/api.js server/routes/api.test.js
git commit -m "feat: enrich /api/skills with family, usedIn and co-occurrence links"
```

---

### Task 6: Skills CSS block

**Files:**
- Modify: `frontend/src/styles/atlas.css`

**Interfaces:**
- Produces: `.skwrap`, `.skmap`, `.sklegend`, `.sklist`, `.skrow` and children — plus `.skmap svg` and `.sklabel`, the two additions needed because this build renders the map as `<svg>` instead of the prototype's `<canvas>`.

- [ ] **Step 1: Write the failing test**

There is no automated test for CSS presence in this codebase (consistent with Phases A-C, where CSS tasks are verified visually in the final live-verification task). Skip to implementation.

- [ ] **Step 2: N/A**

- [ ] **Step 3: Add the CSS block**

In `frontend/src/styles/atlas.css`, insert the following immediately after the `.agtag .d{...}` line (currently line 184, the end of the `/* ============ PROJECTS ============ */` block) and before `/* ============ STUB (unbuilt screens) ============ */` (currently line 186):

```css
/* ============ SKILLS ============ */
.skwrap{display:grid;grid-template-columns:1.15fr .85fr;gap:16px;align-items:stretch}
.skmap{border:1px solid var(--line);border-radius:16px;background:radial-gradient(120% 100% at 30% 0,#12242422,transparent),var(--panel);position:relative;min-height:430px;overflow:hidden}
.skmap svg{position:absolute;inset:0;width:100%;height:100%}
.sklabel{font-family:var(--mono);font-size:3.2px;fill:var(--dim)}
.sklegend{position:absolute;left:16px;bottom:14px;display:flex;gap:14px;font-family:var(--mono);font-size:10.5px;color:var(--dim)}
.sklegend i{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:5px;vertical-align:middle}
.sklist{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:16px;display:flex;flex-direction:column;gap:3px}
.sklist h3{font-size:14px;font-weight:700;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
.skrow{display:flex;align-items:center;gap:11px;padding:9px 8px;border-radius:10px;transition:.25s}
.skrow:hover{background:var(--elev)}
.skrow .rk{font-family:var(--mono);font-size:11px;color:var(--faint);width:18px}
.skrow .nm{font-size:12.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skrow .nm em{display:block;font-family:var(--mono);font-size:9.5px;color:var(--faint);font-style:normal;margin-top:1px}
.skrow .rare{width:8px;height:8px;border-radius:50%}
.skrow .bar{width:74px;height:6px;border-radius:4px;background:var(--line);overflow:hidden}
.skrow .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--teal),var(--amber))}
.skrow .ct{font-family:var(--mono);font-size:11px;color:var(--dim);width:34px;text-align:right}
```

Note: `.skwrap` through `.skrow .ct` are copied verbatim from `docs/design/atlas-prototype.html` (`/* ============ SKILLS ============ */` block), except `#skCanvas{...}` is replaced with `.skmap svg{...}` (identical declarations — `position:absolute;inset:0;width:100%;height:100%` — retargeted from the canvas id to the actual `<svg>` element), and `.sklabel` is new because the prototype drew node labels imperatively via `ctx.fillText` inside `<canvas>`, which has no CSS equivalent to copy.

- [ ] **Step 4: N/A (visual, verified in Task 10)**

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles/atlas.css
git commit -m "feat: add Atlas skills stylesheet"
```

---

### Task 7: Skill map layout math

**Files:**
- Create: `frontend/src/screens/skills/layout.js`
- Create: `frontend/src/screens/skills/layout.test.js`

**Interfaces:**
- Produces:
  - `colorForFamily(family: string): string` — deterministic `var(--<token>)` string, hashed across a fixed 6-color palette.
  - `radiusFor(usageCount: number): number` — node radius in the 0-100 SVG viewBox space, clamped `[3, 9]`.
  - `computeLayout(skills: Array<{id, family, usageCount}>): Array<{id, family, x, y, r, color}>` — deterministic, family-clustered positions, each clamped inside `[10, 90]` on both axes.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/screens/skills/layout.test.js`:

```js
import { test, expect } from 'vitest';
import { colorForFamily, radiusFor, computeLayout } from './layout';

test('colorForFamily is deterministic for the same family name', () => {
  expect(colorForFamily('superpowers')).toBe(colorForFamily('superpowers'));
});

test('colorForFamily can differ across distinct family names', () => {
  const colors = new Set(['superpowers', 'anthropic-skills', 'product-management', 'personal'].map(colorForFamily));
  expect(colors.size).toBeGreaterThan(1);
});

test('radiusFor grows with usage but stays clamped between 3 and 9', () => {
  expect(radiusFor(0)).toBeCloseTo(3);
  expect(radiusFor(1)).toBeCloseTo(4.3);
  expect(radiusFor(100)).toBe(9);
});

test('computeLayout places a single skill at the map center', () => {
  const nodes = computeLayout([{ id: 'solo', family: 'personal', usageCount: 2 }]);
  expect(nodes).toEqual([
    { id: 'solo', family: 'personal', x: 50, y: 50, r: radiusFor(2), color: colorForFamily('personal') },
  ]);
});

test('computeLayout keeps every node inside the 10..90 viewBox margin', () => {
  const skills = [
    { id: 'a', family: 'fam1', usageCount: 3 },
    { id: 'b', family: 'fam1', usageCount: 1 },
    { id: 'c', family: 'fam2', usageCount: 5 },
    { id: 'd', family: 'fam3', usageCount: 2 },
  ];
  for (const n of computeLayout(skills)) {
    expect(n.x).toBeGreaterThanOrEqual(10);
    expect(n.x).toBeLessThanOrEqual(90);
    expect(n.y).toBeGreaterThanOrEqual(10);
    expect(n.y).toBeLessThanOrEqual(90);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/screens/skills/layout.test.js` (from `frontend/`)
Expected: FAIL — cannot find module `./layout`.

- [ ] **Step 3: Write minimal implementation**

Create `frontend/src/screens/skills/layout.js`:

```js
const PALETTE = ['--amber', '--teal', '--violet', '--good', '--warn', '--crit'];

function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function colorForFamily(family) {
  const idx = hashString(family) % PALETTE.length;
  return `var(${PALETTE[idx]})`;
}

export function radiusFor(usageCount) {
  return Math.min(3 + usageCount * 1.3, 9);
}

export function computeLayout(skills) {
  const families = Array.from(new Set(skills.map((s) => s.family))).sort();
  const nodes = [];

  families.forEach((family, fi) => {
    const members = skills.filter((s) => s.family === family).sort((a, b) => a.id.localeCompare(b.id));
    const single = families.length === 1;
    const angle = single ? 0 : (2 * Math.PI * fi) / families.length - Math.PI / 2;
    const anchorRadius = single ? 0 : 30;
    const anchorX = 50 + Math.cos(angle) * anchorRadius;
    const anchorY = 50 + Math.sin(angle) * anchorRadius;

    members.forEach((skill, mi) => {
      const spread = members.length <= 1 ? 0 : 14;
      const subAngle = (2 * Math.PI * mi) / members.length;
      const x = clamp(anchorX + Math.cos(subAngle) * spread, 10, 90);
      const y = clamp(anchorY + Math.sin(subAngle) * spread, 10, 90);
      nodes.push({ id: skill.id, family, x, y, r: radiusFor(skill.usageCount), color: colorForFamily(family) });
    });
  });

  return nodes;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/screens/skills/layout.test.js` (from `frontend/`)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/skills/layout.js frontend/src/screens/skills/layout.test.js
git commit -m "feat: add deterministic skill constellation layout math"
```

---

### Task 8: Skill map SVG component

**Files:**
- Create: `frontend/src/screens/skills/SkillMap.jsx`
- Create: `frontend/src/screens/skills/SkillMap.test.jsx`

**Interfaces:**
- Consumes: `computeLayout`, `colorForFamily` (Task 7).
- Produces: `<SkillMap skills={Array<{id,family,usageCount}>} links={Array<{source,target,weight}>} />` — a default export rendering `.skmap > svg + .sklegend`. Links whose `source`/`target` aren't in `skills` are silently dropped (can happen since the co-occurrence graph is computed from all-time sessions while the map only shows currently-caught skills).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/screens/skills/SkillMap.test.jsx`:

```jsx
import { render, screen } from '@testing-library/react';
import { test, expect } from 'vitest';
import SkillMap from './SkillMap';

const SKILLS = [
  { id: 'superpowers:brainstorming', family: 'superpowers', usageCount: 3 },
  { id: 'superpowers:writing-plans', family: 'superpowers', usageCount: 2 },
  { id: 'init', family: 'personal', usageCount: 1 },
];
const LINKS = [
  { source: 'superpowers:brainstorming', target: 'superpowers:writing-plans', weight: 2 },
  { source: 'superpowers:brainstorming', target: 'unknown-skill', weight: 1 },
];

test('renders one node per skill and drops links to skills not in the catalog', () => {
  const { container } = render(<SkillMap skills={SKILLS} links={LINKS} />);
  expect(container.querySelectorAll('.sknode')).toHaveLength(3);
  expect(container.querySelectorAll('line')).toHaveLength(1);
  expect(screen.getByText('brainstorming')).toBeInTheDocument();
  expect(screen.getByText('init')).toBeInTheDocument();
});

test('renders a legend entry per distinct family', () => {
  render(<SkillMap skills={SKILLS} links={[]} />);
  const svg = screen.getByRole('img', { name: 'Skill constellation map' });
  const legend = svg.closest('.skmap').querySelector('.sklegend');
  expect(legend.textContent).toContain('superpowers');
  expect(legend.textContent).toContain('personal');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/screens/skills/SkillMap.test.jsx` (from `frontend/`)
Expected: FAIL — cannot find module `./SkillMap`.

- [ ] **Step 3: Write minimal implementation**

Create `frontend/src/screens/skills/SkillMap.jsx`:

```jsx
import { useMemo } from 'react';
import { computeLayout, colorForFamily } from './layout';

function shortName(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? id : id.slice(idx + 1);
}

export default function SkillMap({ skills, links }) {
  const nodes = useMemo(() => computeLayout(skills), [skills]);
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const families = useMemo(() => Array.from(new Set(skills.map((s) => s.family))).sort(), [skills]);
  const edges = useMemo(
    () => links.filter((l) => nodeById.has(l.source) && nodeById.has(l.target)),
    [links, nodeById]
  );

  return (
    <div className="skmap">
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Skill constellation map">
        {edges.map((e) => {
          const a = nodeById.get(e.source);
          const b = nodeById.get(e.target);
          return (
            <line
              key={`${e.source}::${e.target}`}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={a.color} strokeOpacity={Math.min(0.15 + e.weight * 0.1, 0.5)} strokeWidth="0.4"
            />
          );
        })}
        {nodes.map((n) => (
          <g key={n.id} className="sknode">
            <circle cx={n.x} cy={n.y} r={n.r * 1.7} fill={n.color} fillOpacity="0.15" />
            <circle cx={n.x} cy={n.y} r={n.r * 0.7} fill={n.color} />
            <text x={n.x} y={n.y + n.r + 4} textAnchor="middle" className="sklabel">{shortName(n.id)}</text>
          </g>
        ))}
      </svg>
      <div className="sklegend">
        {families.map((f) => (
          <span key={f}><i style={{ background: colorForFamily(f) }} />{f}</span>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/screens/skills/SkillMap.test.jsx` (from `frontend/`)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/skills/SkillMap.jsx frontend/src/screens/skills/SkillMap.test.jsx
git commit -m "feat: render the skill constellation map as SVG"
```

---

### Task 9: Real Skills screen + ranked list

**Files:**
- Modify: `frontend/src/screens/Skills.jsx` (replace the stub entirely)
- Create: `frontend/src/screens/Skills.test.jsx`
- Modify: `frontend/src/App.test.jsx`

**Interfaces:**
- Consumes: `fetchSkills` (already exists in `frontend/src/api.js:17-19`, unchanged); `SkillMap` (Task 8); `colorForFamily` (Task 7).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/screens/Skills.test.jsx`:

```jsx
import { render, screen, waitFor, within } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import Skills from './Skills';

const DATA = {
  enabled: true,
  skills: [
    { id: 'superpowers:brainstorming', type: 'skill', caught: true, usageCount: 4, lastUsedAt: 1, rarity: 'rare', family: 'superpowers', usedIn: ['Atlas'] },
    { id: 'init', type: 'skill', caught: true, usageCount: 1, lastUsedAt: 1, rarity: 'common', family: 'personal', usedIn: [] },
    { id: 'superpowers:systematic-debugging', type: 'skill', caught: false, usageCount: 0, lastUsedAt: null, rarity: 'uncaught', family: 'superpowers', usedIn: [] },
  ],
  plugins: [],
  links: [{ source: 'superpowers:brainstorming', target: 'init', weight: 1 }],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders the ranked list with only caught skills, most-used first', async () => {
  mock(DATA);
  render(<Skills />);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument());

  const list = screen.getByText('Most used').closest('.sklist');
  expect(within(list).getByText('brainstorming')).toBeInTheDocument();
  expect(within(list).getByText('init')).toBeInTheDocument();
  expect(within(list).queryByText('systematic-debugging')).not.toBeInTheDocument();
  expect(within(list).getByText('4×')).toBeInTheDocument();
});

test('shows an empty state when no skills have been used', async () => {
  mock({ enabled: true, skills: [], plugins: [], links: [] });
  render(<Skills />);
  await waitFor(() => expect(screen.getByText(/No skills used yet/i)).toBeInTheDocument());
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false, skills: [], plugins: [], links: [] });
  render(<Skills />);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});
```

Update the shared fetch mock in `frontend/src/App.test.jsx`'s `beforeEach` (currently lines 5-17) so the Skills screen doesn't crash when App's test navigates to it (that mock currently returns a Board-shaped payload for every fetch call, with no `skills`/`links` keys):

```js
beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          enabled: true,
          counts: { backlog: 0, next: 0, inprogress: 0, done: 0 },
          columns: { backlog: [], next: [], inprogress: [], done: [] },
          skills: [],
          plugins: [],
          links: [],
        }),
    })
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/screens/Skills.test.jsx src/App.test.jsx` (from `frontend/`)
Expected: FAIL — `Skills.test.jsx` fails because the current stub never fetches or renders a `.sklist`; `App.test.jsx` still passes at this point (its own fix is only needed once Skills.jsx is rewritten in Step 3) — note if it fails here on `TypeError: data.skills is undefined`, that confirms the mock update above is load-bearing.

- [ ] **Step 3: Write minimal implementation**

Replace `frontend/src/screens/Skills.jsx` entirely:

```jsx
import { useEffect, useState } from 'react';
import { fetchSkills } from '../api';
import SkillMap from './skills/SkillMap';
import { colorForFamily } from './skills/layout';

function shortName(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? id : id.slice(idx + 1);
}

export default function Skills() {
  const [data, setData] = useState(null);

  useEffect(() => { fetchSkills().then(setData).catch(() => setData(null)); }, []);

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Capabilities</div>
        <h1>Skills</h1>
        <p>The skills you actually reach for — mapped by family, ranked by use, tied to where you used them.</p>
      </div>
    </div>
  );

  if (!data) return <>{head}<p className="mut">Mapping your skills…</p></>;
  if (data.enabled === false) return <>{head}<p className="mut">Skills are turned off in Settings.</p></>;

  const caught = data.skills.filter((s) => s.caught).sort((a, b) => b.usageCount - a.usageCount);
  if (!caught.length) {
    return <>{head}<p className="mut">No skills used yet — they appear here once an agent invokes one.</p></>;
  }

  const max = caught[0].usageCount;

  return (
    <>
      {head}
      <div className="skwrap">
        <SkillMap skills={caught} links={data.links} />
        <div className="sklist">
          <h3>Most used</h3>
          {caught.map((s, i) => (
            <div className="skrow" key={s.id}>
              <span className="rk">{String(i + 1).padStart(2, '0')}</span>
              <span className="rare" style={{ background: colorForFamily(s.family) }} />
              <span className="nm">
                {shortName(s.id)}
                <em>{s.family}{s.usedIn.length ? ` · ${s.usedIn.join(', ')}` : ''}</em>
              </span>
              <span className="bar"><i style={{ width: `${Math.round((s.usageCount / max) * 100)}%` }} /></span>
              <span className="ct">{s.usageCount}×</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/screens/Skills.test.jsx src/App.test.jsx` (from `frontend/`)
Expected: PASS (all tests in both files).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/Skills.jsx frontend/src/screens/Skills.test.jsx frontend/src/App.test.jsx
git commit -m "feat: build the real Atlas Skills screen"
```

---

### Task 10: Full-suite check and live verification against real data

**Files:** None (verification only).

- [ ] **Step 1: Run the full backend and frontend test suites**

```bash
npm test
npm --prefix frontend run build
(cd frontend && npx vitest run)
```

Expected: all backend Jest suites pass, `vite build` succeeds, all Vitest files pass — no regressions in Board/Overview/Projects/App suites from the shared-mock or route changes.

- [ ] **Step 2: Start both servers and hit the real API**

```bash
node server/index.js &
```

```bash
curl -s http://localhost:4173/api/skills | python3 -m json.tool | head -60
```

Expected: `enabled: true`, a non-empty `skills` array with real ids (e.g. `superpowers:brainstorming`), each caught entry carrying a real `family` and a `usedIn` array of actual project names from `~/.claude`, and a non-empty `links` array.

- [ ] **Step 3: Open the app in the browser and verify the screen**

Use the Browser MCP tools:
- `preview_start` with `{name: "..."}` per `.claude/launch.json` (or navigate to `http://localhost:4173` if serving the built frontend, or the Vite dev port if running `npm run dev`).
- `navigate` to the app, click the **Skills** nav entry (or press `4`).
- `read_page` / `computer` screenshot to confirm: the constellation map renders visible nodes with labels and at least one link line; the legend lists real family names; the ranked list on the right shows real skill names, family/usedIn sub-labels, proportional bars, and counts matching the curl output.
- `read_console_messages` — confirm no errors.
- Check for overflow: node labels shouldn't clip outside `.skmap`, and `.sklist` rows shouldn't overflow horizontally.

If any issue is found, fix the source and re-run from Step 1.

- [ ] **Step 4: Commit the verification**

```bash
git commit --allow-empty -m "chore: verify Atlas Skills against real Claude data"
```

## Self-Review Notes

- **Spec coverage:** constellation map sized-by-use/coloured-by-family with links (Tasks 7-8), ranked "most used" list with usage bars, family dot, count, and where each was used (Task 9), `/api/skills` enrichment: families, graph links, used-in (Tasks 2-3, 5). The prototype's `Map`/`By family` pill toggle is intentionally **not** implemented — Overview and Projects already established the precedent of skipping decorative, non-data-bearing prototype affordances (neither uses the `pillrow` pattern either).
- **No fabrication:** `usedIn` only lists projects a skill's sessions actually touched (Task 3, mirroring Phase C's touched-file logic exactly); uncaught skills are excluded from the map/list rather than drawn at a fabricated zero position; the prototype's "last 30 days" sub-label on the list is dropped since usage counts in `~/.claude.json` are all-time totals with no daily breakdown to slice by.
- **Canvas → SVG:** deliberate deviation from the prototype's literal `<canvas>` markup, consistent with Phase C's `Preview` component precedent, and necessary because jsdom has no real 2D canvas context (would make the component untestable or require a new native dependency, which the local-only/no-new-deps constraint rules out).
