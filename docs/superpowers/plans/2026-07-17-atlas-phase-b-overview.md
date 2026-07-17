# Atlas Phase B — Overview Screen

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Atlas **Overview** screen — the bento grid of real usage: builder level + XP, highlighted achievements, tokens with sparkline, streak, top model, estimated cost, ideas discussed, things automated, tool usage — backed by a new `/api/overview`.

**Architecture:** Extend the session parser to capture per-model token splits and tool-call counts (both already present in the JSONL but currently dropped). Add a bundled pricing table to turn those splits into cost estimates, plus pure aggregation helpers for the daily sparkline series, model share, level titles and achievement unlock times. A new `/api/overview` route composes them; the React screen renders the prototype's bento markup.

**Tech Stack:** Node.js, Express 5, Jest (backend), React 19 (Vite), plain CSS tokens, Framer Motion via existing `src/motion/`, Vitest + @testing-library/react.

## Global Constraints

- Plain JavaScript/JSX only — no TypeScript.
- **`docs/design/atlas-prototype.html` is the canonical visual reference.** Copy the OVERVIEW/BENTO CSS and markup structure from it verbatim. Do not invent colours, class names, or spacing.
- Style only through existing Atlas tokens (`var(--amber)` etc.). Never hardcode a hex in a component.
- Amber is reserved for live/you/newest; teal is the data colour. All numerals/labels use `--mono` with tabular-nums.
- **READ-ONLY** over `~/.claude` and project repos. The only writable location is the app state dir.
- Malformed/partial JSONL lines are skipped, never fatal.
- **Cost is an estimate and must be labelled as such.** Pricing values are bundled and versioned; never present them as billed amounts.
- Reuse the existing `frontend/src/motion/` primitives (`CountUp`, `Reveal`) — do not reimplement motion gating inline.
- Backend tests: `npx jest` from repo root. Frontend: `npx vitest run` from `frontend/`. Both suites must stay green.

---

### Task 1: Capture models and tools in the session parser

**Files:**
- Modify: `server/parsers/sessions.js`
- Modify: `server/parsers/sessions.test.js`
- Create: `server/parsers/__fixtures__/model-tools-session.jsonl`

**Interfaces:**
- Produces: two NEW fields on the existing `Session` shape (everything else unchanged):
  - `models: { [modelId]: { input, output, cacheCreation, cacheRead } }` — per-model token splits, summed across assistant turns. The literal model id `<synthetic>` is **excluded**.
  - `tools: { [toolName]: count }` — count of `tool_use` content blocks by tool name.
  Tasks 2, 3 and 5 consume both.

- [ ] **Step 1: Write the fixture**

```jsonl
{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"sess-m","cwd":"/Users/test/proj"}
{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"sess-m","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":10,"output_tokens":20,"cache_creation_input_tokens":5,"cache_read_input_tokens":100},"content":[{"type":"tool_use","name":"Bash"},{"type":"text","text":"hi"},{"type":"tool_use","name":"Read"}]}}
{"type":"assistant","timestamp":"2026-07-01T10:01:00.000Z","sessionId":"sess-m","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1,"output_tokens":2,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Bash"}]}}
{"type":"assistant","timestamp":"2026-07-01T10:02:00.000Z","sessionId":"sess-m","cwd":"/Users/test/proj","message":{"model":"claude-opus-4-8","usage":{"input_tokens":7,"output_tokens":8,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[]}}
{"type":"assistant","timestamp":"2026-07-01T10:03:00.000Z","sessionId":"sess-m","cwd":"/Users/test/proj","message":{"model":"<synthetic>","usage":{"input_tokens":999,"output_tokens":999,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[]}}
```

- [ ] **Step 2: Write the failing test — append to `server/parsers/sessions.test.js`**

```js
test('captures per-model token splits and tool counts, excluding <synthetic>', async () => {
  const file = path.join(__dirname, '__fixtures__', 'model-tools-session.jsonl');
  const session = await parseSessionFile(file);

  expect(session.models['claude-sonnet-5']).toEqual({ input: 11, output: 22, cacheCreation: 5, cacheRead: 100 });
  expect(session.models['claude-opus-4-8']).toEqual({ input: 7, output: 8, cacheCreation: 0, cacheRead: 0 });
  expect(session.models['<synthetic>']).toBeUndefined();
  expect(session.tools).toEqual({ Bash: 2, Read: 1 });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npx jest server/parsers/sessions.test.js`
Expected: FAIL — `session.models` is undefined.

- [ ] **Step 4: Modify `server/parsers/sessions.js`**

Read the file first. Add two accumulators beside the existing `tokens` accumulator:

```js
  const models = {};
  const tools = {};
```

Inside the per-entry loop, directly after the existing `const usage = entry.message && entry.message.usage;` block, add:

```js
    const msg = entry.message;
    if (msg && usage && msg.model && msg.model !== '<synthetic>') {
      const m = models[msg.model] || (models[msg.model] = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });
      m.input += usage.input_tokens || 0;
      m.output += usage.output_tokens || 0;
      m.cacheCreation += usage.cache_creation_input_tokens || 0;
      m.cacheRead += usage.cache_read_input_tokens || 0;
    }
    if (msg && Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (block && block.type === 'tool_use' && block.name) {
          tools[block.name] = (tools[block.name] || 0) + 1;
        }
      }
    }
```

Add `models,` and `tools,` to the returned object alongside `tokens`.

- [ ] **Step 5: Run the full backend suite**

Run: `npx jest`
Expected: PASS — the new test passes and every existing suite still passes (added fields don't break existing assertions).

- [ ] **Step 6: Commit**

```bash
git add server/parsers/sessions.js server/parsers/sessions.test.js server/parsers/__fixtures__/model-tools-session.jsonl
git commit -m "feat: capture per-model token splits and tool counts when parsing sessions"
```

---

### Task 2: Pricing table and cost estimation

**Files:**
- Create: `server/data/pricing.js`
- Test: `server/data/pricing.test.js`

**Interfaces:**
- Consumes: the `models` shape from Task 1.
- Produces: `PRICING` (map of modelId → `{ input, output }` USD per 1M tokens), `CACHE_WRITE_MULTIPLIER` (1.25), `CACHE_READ_MULTIPLIER` (0.1), `costForModels(models): number` — USD estimate summed across models; unknown model ids contribute 0. Tasks 3 and 5 consume `costForModels`.

**Pricing provenance (do not alter these numbers):** taken from the bundled Anthropic model catalogue — Fable 5 $10/$50, Opus 4.8/4.7/4.6 $5/$25, Sonnet 5 $3/$15, Sonnet 4.6 $3/$15, Haiku 4.5 $1/$5 per 1M tokens. Cache writes bill at 1.25× the input rate (5-minute TTL) and cache reads at 0.1× the input rate.

- [ ] **Step 1: Write the failing test**

```js
// server/data/pricing.test.js
const { costForModels, PRICING } = require('./pricing');

test('costForModels prices input, output, cache write and cache read', () => {
  // 1M input @ $3 + 1M output @ $15 + 1M cacheCreation @ 3*1.25 + 1M cacheRead @ 3*0.1
  const cost = costForModels({
    'claude-sonnet-5': { input: 1e6, output: 1e6, cacheCreation: 1e6, cacheRead: 1e6 },
  });
  expect(cost).toBeCloseTo(3 + 15 + 3.75 + 0.3, 5);
});

test('costForModels sums across models and ignores unknown ids', () => {
  const cost = costForModels({
    'claude-opus-4-8': { input: 1e6, output: 0, cacheCreation: 0, cacheRead: 0 },
    'totally-made-up': { input: 1e9, output: 1e9, cacheCreation: 0, cacheRead: 0 },
  });
  expect(cost).toBeCloseTo(5, 5);
});

test('costForModels returns 0 for empty input', () => {
  expect(costForModels({})).toBe(0);
  expect(costForModels(undefined)).toBe(0);
});

test('PRICING carries the known model ids', () => {
  expect(PRICING['claude-sonnet-5']).toEqual({ input: 3, output: 15 });
  expect(PRICING['claude-opus-4-8']).toEqual({ input: 5, output: 25 });
  expect(PRICING['claude-haiku-4-5']).toEqual({ input: 1, output: 5 });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx jest server/data/pricing.test.js`
Expected: FAIL — `Cannot find module './pricing'`

- [ ] **Step 3: Write `server/data/pricing.js`**

```js
// USD per 1,000,000 tokens. Bundled estimates from the Anthropic model
// catalogue — NOT billed amounts. Update when pricing changes.
const PRICING_VERSION = '2026-07-17';

const PRICING = {
  'claude-fable-5': { input: 10, output: 50 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-opus-4-7': { input: 5, output: 25 },
  'claude-opus-4-6': { input: 5, output: 25 },
  'claude-sonnet-5': { input: 3, output: 15 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

const CACHE_WRITE_MULTIPLIER = 1.25; // 5-minute TTL cache writes
const CACHE_READ_MULTIPLIER = 0.1;

function costForModels(models) {
  let total = 0;
  for (const [id, t] of Object.entries(models || {})) {
    const rate = PRICING[id];
    if (!rate || !t) continue;
    total += ((t.input || 0) / 1e6) * rate.input;
    total += ((t.output || 0) / 1e6) * rate.output;
    total += ((t.cacheCreation || 0) / 1e6) * rate.input * CACHE_WRITE_MULTIPLIER;
    total += ((t.cacheRead || 0) / 1e6) * rate.input * CACHE_READ_MULTIPLIER;
  }
  return total;
}

module.exports = { PRICING, PRICING_VERSION, CACHE_WRITE_MULTIPLIER, CACHE_READ_MULTIPLIER, costForModels };
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx jest server/data/pricing.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/data/pricing.js server/data/pricing.test.js
git commit -m "feat: add bundled model pricing table and cost estimation"
```

---

### Task 3: Overview aggregation

**Files:**
- Create: `server/overview/aggregate.js`
- Test: `server/overview/aggregate.test.js`

**Interfaces:**
- Consumes: the `Session` shape (with `models`/`tools` from Task 1); `costForModels` (Task 2).
- Produces (pure, no I/O):
  - `mergeModels(sessions): { [id]: {input,output,cacheCreation,cacheRead} }`
  - `mergeTools(sessions): { [name]: count }`
  - `topModel(models): { id, share } | null` — highest total-token model; `share` is 0–1 of all tokens.
  - `dailyTokens(sessions, days, now): [{ date, tokens }]` — one entry per day, oldest→newest, zero-filled.
  - `activeDays(sessions): number` — distinct `YYYY-MM-DD` in `endTime`.
  - `titleForLevel(level): string` — `<5 Apprentice`, `<15 Builder`, `<25 Architect`, else `Luminary`.
  Task 5 consumes all of them.

- [ ] **Step 1: Write the failing tests**

```js
// server/overview/aggregate.test.js
const { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel } = require('./aggregate');

function s(over) {
  return { endTime: null, models: {}, tools: {}, tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 }, ...over };
}

test('mergeModels and mergeTools sum across sessions', () => {
  const sessions = [
    s({ models: { a: { input: 1, output: 2, cacheCreation: 0, cacheRead: 0 } }, tools: { Bash: 2 } }),
    s({ models: { a: { input: 3, output: 4, cacheCreation: 1, cacheRead: 5 } }, tools: { Bash: 1, Read: 4 } }),
  ];
  expect(mergeModels(sessions)).toEqual({ a: { input: 4, output: 6, cacheCreation: 1, cacheRead: 5 } });
  expect(mergeTools(sessions)).toEqual({ Bash: 3, Read: 4 });
});

test('topModel returns the biggest by total tokens with its share', () => {
  const models = {
    big: { input: 70, output: 0, cacheCreation: 0, cacheRead: 0 },
    small: { input: 30, output: 0, cacheCreation: 0, cacheRead: 0 },
  };
  expect(topModel(models)).toEqual({ id: 'big', share: 0.7 });
  expect(topModel({})).toBeNull();
});

test('dailyTokens zero-fills and buckets by end date, oldest first', () => {
  const now = new Date('2026-07-03T12:00:00Z').getTime();
  const sessions = [
    s({ endTime: '2026-07-03T09:00:00.000Z', tokens: { input: 5, output: 5, cacheCreation: 0, cacheRead: 0 } }),
    s({ endTime: '2026-07-01T09:00:00.000Z', tokens: { input: 1, output: 1, cacheCreation: 0, cacheRead: 0 } }),
  ];
  expect(dailyTokens(sessions, 3, now)).toEqual([
    { date: '2026-07-01', tokens: 2 },
    { date: '2026-07-02', tokens: 0 },
    { date: '2026-07-03', tokens: 10 },
  ]);
});

test('activeDays counts distinct days', () => {
  const sessions = [
    s({ endTime: '2026-07-01T09:00:00.000Z' }),
    s({ endTime: '2026-07-01T20:00:00.000Z' }),
    s({ endTime: '2026-07-02T09:00:00.000Z' }),
    s({ endTime: null }),
  ];
  expect(activeDays(sessions)).toBe(2);
});

test('titleForLevel buckets levels', () => {
  expect(titleForLevel(1)).toBe('Apprentice');
  expect(titleForLevel(10)).toBe('Builder');
  expect(titleForLevel(24)).toBe('Architect');
  expect(titleForLevel(25)).toBe('Luminary');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest server/overview/aggregate.test.js`
Expected: FAIL — `Cannot find module './aggregate'`

- [ ] **Step 3: Write `server/overview/aggregate.js`**

```js
const EMPTY = () => ({ input: 0, output: 0, cacheCreation: 0, cacheRead: 0 });

function tokenTotal(t) {
  return (t.input || 0) + (t.output || 0) + (t.cacheCreation || 0) + (t.cacheRead || 0);
}

function mergeModels(sessions) {
  const out = {};
  for (const s of sessions) {
    for (const [id, t] of Object.entries(s.models || {})) {
      const m = out[id] || (out[id] = EMPTY());
      m.input += t.input || 0;
      m.output += t.output || 0;
      m.cacheCreation += t.cacheCreation || 0;
      m.cacheRead += t.cacheRead || 0;
    }
  }
  return out;
}

function mergeTools(sessions) {
  const out = {};
  for (const s of sessions) {
    for (const [name, n] of Object.entries(s.tools || {})) {
      out[name] = (out[name] || 0) + n;
    }
  }
  return out;
}

function topModel(models) {
  const entries = Object.entries(models || {});
  if (!entries.length) return null;
  const totals = entries.map(([id, t]) => [id, tokenTotal(t)]);
  const all = totals.reduce((sum, [, n]) => sum + n, 0);
  const best = totals.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { id: best[0], share: all ? best[1] / all : 0 };
}

function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function dailyTokens(sessions, days, now) {
  const buckets = new Map();
  for (let i = days - 1; i >= 0; i--) {
    buckets.set(dayKey(now - i * 86400000), 0);
  }
  for (const s of sessions) {
    if (!s.endTime) continue;
    const key = s.endTime.slice(0, 10);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + tokenTotal(s.tokens || {}));
  }
  return Array.from(buckets.entries()).map(([date, tokens]) => ({ date, tokens }));
}

function activeDays(sessions) {
  const set = new Set();
  for (const s of sessions) if (s.endTime) set.add(s.endTime.slice(0, 10));
  return set.size;
}

function titleForLevel(level) {
  if (level < 5) return 'Apprentice';
  if (level < 15) return 'Builder';
  if (level < 25) return 'Architect';
  return 'Luminary';
}

module.exports = { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel, tokenTotal };
```

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest server/overview/aggregate.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/overview/
git commit -m "feat: add overview aggregation (models, tools, sparkline, level titles)"
```

---

### Task 4: Ideas and automations counters

**Files:**
- Create: `server/overview/inventory.js`
- Test: `server/overview/inventory.test.js`

**Interfaces:**
- Produces (read-only, structural — never reads conversation text):
  - `countIdeas(claudeHome): { plans, specs, total }` — `plans` = `*.md` in `<claudeHome>/plans/`; `specs` = `*.md` under any `<claudeHome>/projects/*/memory/` whose basename is NOT `MEMORY.md`; `total` = sum.
  - `countAutomations(claudeHome): { hooks, tasks, total }` — `hooks` = number of hook entries across `settings.json` + `settings.local.json` (`hooks` object: sum of array lengths per event); `tasks` = `*.json` files in `<claudeHome>/tasks/`; `total` = sum.
  Both return zeroes rather than throwing when paths are absent or files are unparseable. Task 5 consumes both.

- [ ] **Step 1: Write the failing tests**

```js
// server/overview/inventory.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { countIdeas, countAutomations } = require('./inventory');

function home() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
}

test('countIdeas counts plans and memory specs, skipping the MEMORY.md index', () => {
  const h = home();
  fs.mkdirSync(path.join(h, 'plans'), { recursive: true });
  fs.writeFileSync(path.join(h, 'plans', 'a.md'), '#');
  fs.writeFileSync(path.join(h, 'plans', 'b.md'), '#');
  fs.mkdirSync(path.join(h, 'projects', 'p', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(h, 'projects', 'p', 'memory', 'MEMORY.md'), '#');
  fs.writeFileSync(path.join(h, 'projects', 'p', 'memory', 'project_x.md'), '#');

  expect(countIdeas(h)).toEqual({ plans: 2, specs: 1, total: 3 });
});

test('countAutomations counts hook entries and task files', () => {
  const h = home();
  fs.writeFileSync(
    path.join(h, 'settings.json'),
    JSON.stringify({ hooks: { SessionStart: [{ a: 1 }, { b: 2 }], Stop: [{ c: 3 }] } })
  );
  fs.mkdirSync(path.join(h, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(h, 'tasks', 't1.json'), '{}');

  expect(countAutomations(h)).toEqual({ hooks: 3, tasks: 1, total: 4 });
});

test('both return zeroes on a bare home and never throw', () => {
  const h = home();
  expect(countIdeas(h)).toEqual({ plans: 0, specs: 0, total: 0 });
  expect(countAutomations(h)).toEqual({ hooks: 0, tasks: 0, total: 0 });
});

test('countAutomations survives a corrupt settings file', () => {
  const h = home();
  fs.writeFileSync(path.join(h, 'settings.json'), 'not json{');
  expect(countAutomations(h)).toEqual({ hooks: 0, tasks: 0, total: 0 });
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest server/overview/inventory.test.js`
Expected: FAIL — `Cannot find module './inventory'`

- [ ] **Step 3: Write `server/overview/inventory.js`**

```js
const fs = require('fs');
const path = require('path');

function listFiles(dir, ext) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith(ext));
  } catch (err) {
    return [];
  }
}

function countIdeas(claudeHome) {
  const plans = listFiles(path.join(claudeHome, 'plans'), '.md').length;

  let specs = 0;
  const projectsRoot = path.join(claudeHome, 'projects');
  try {
    for (const entry of fs.readdirSync(projectsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      specs += listFiles(path.join(projectsRoot, entry.name, 'memory'), '.md').filter(
        (f) => f.toLowerCase() !== 'memory.md'
      ).length;
    }
  } catch (err) {
    /* no projects dir */
  }

  return { plans, specs, total: plans + specs };
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return null;
  }
}

function countHooksIn(file) {
  const cfg = readJson(file);
  if (!cfg || !cfg.hooks || typeof cfg.hooks !== 'object') return 0;
  let n = 0;
  for (const list of Object.values(cfg.hooks)) {
    if (Array.isArray(list)) n += list.length;
  }
  return n;
}

function countAutomations(claudeHome) {
  const hooks =
    countHooksIn(path.join(claudeHome, 'settings.json')) +
    countHooksIn(path.join(claudeHome, 'settings.local.json'));
  const tasks = listFiles(path.join(claudeHome, 'tasks'), '.json').length;
  return { hooks, tasks, total: hooks + tasks };
}

module.exports = { countIdeas, countAutomations };
```

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest server/overview/inventory.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/overview/inventory.js server/overview/inventory.test.js
git commit -m "feat: count ideas (plans/specs) and automations (hooks/tasks)"
```

---

### Task 5: `/api/overview` route

**Files:**
- Create: `server/routes/overview.js`
- Modify: `server/index.js` — mount the router
- Test: `server/routes/overview.test.js`

**Interfaces:**
- Consumes: `parseAllSessionsCached` (existing), `loadClaudeJson` (existing), `xpFor`/`levelFor`/`xpForLevel`/`computeStreak`/`computeSummary`/`computeAchievements` from `server/aggregate.js` (existing), Task 3's helpers, Task 4's counters, `costForModels` (Task 2), `isFeatureEnabled` (existing), `CLAUDE_HOME`/`CLAUDE_PROJECTS`/`CLAUDE_JSON_PATH` (existing).
- Produces: `GET /api/overview` →
  ```
  { enabled, level, levelTitle, xp, xpForNextLevel, sessions, tokens, activeDays,
    streak, cost: { usd, estimate: true }, topModel: {id, share}|null,
    daily: [{date, tokens}], tools: {name: count}, toolTotal,
    ideas: {plans, specs, total}, automations: {hooks, tasks, total},
    achievements: [{id, name, description, unlocked}] }
  ```
  Feature toggle key is `insights`; when disabled the route returns `{ enabled: false }` and does NO scanning. Task 7 (screen) consumes this exact shape.

- [ ] **Step 1: Write the failing test**

```js
// server/routes/overview.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
beforeAll(() => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-home-'));
  const proj = path.join(home, 'projects', '-Users-test-proj');
  fs.mkdirSync(proj, { recursive: true });
  fs.writeFileSync(
    path.join(proj, 'sess-1.jsonl'),
    [
      '{"type":"user","timestamp":"2026-07-01T10:00:00.000Z","sessionId":"s1","cwd":"/Users/test/proj"}',
      '{"type":"assistant","timestamp":"2026-07-01T10:00:05.000Z","sessionId":"s1","cwd":"/Users/test/proj","message":{"model":"claude-sonnet-5","usage":{"input_tokens":1000000,"output_tokens":0,"cache_creation_input_tokens":0,"cache_read_input_tokens":0},"content":[{"type":"tool_use","name":"Bash"}]}}',
    ].join('\n')
  );
  fs.mkdirSync(path.join(home, 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(home, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {} }));
  const claudeJson = path.join(home, 'cj.json');
  fs.writeFileSync(claudeJson, JSON.stringify({ skillUsage: { 'my-skill': { usageCount: 2 } }, pluginUsage: {} }));

  process.env.CLAUDE_HOME_OVERRIDE = home;
  process.env.CLAUDE_JSON_OVERRIDE = claudeJson;
  process.env.DASHBOARD_STATE_OVERRIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-state-'));
  jest.resetModules();
  app = require('../index');
});
afterAll(() => {
  delete process.env.CLAUDE_HOME_OVERRIDE;
  delete process.env.CLAUDE_JSON_OVERRIDE;
  delete process.env.DASHBOARD_STATE_OVERRIDE;
});

test('GET /api/overview returns level, tokens, cost and model share', async () => {
  const res = await request(app).get('/api/overview');
  expect(res.status).toBe(200);
  expect(res.body.enabled).toBe(true);
  expect(res.body.sessions).toBe(1);
  expect(res.body.tokens).toBe(1000000);
  expect(res.body.topModel).toEqual({ id: 'claude-sonnet-5', share: 1 });
  // 1M input tokens on sonnet-5 @ $3/1M
  expect(res.body.cost.usd).toBeCloseTo(3, 5);
  expect(res.body.cost.estimate).toBe(true);
  expect(res.body.tools).toEqual({ Bash: 1 });
  expect(res.body).toHaveProperty('levelTitle');
  expect(Array.isArray(res.body.daily)).toBe(true);
  expect(Array.isArray(res.body.achievements)).toBe(true);
});

test('GET /api/overview short-circuits when the insights feature is off', async () => {
  await request(app).post('/api/config').send({ features: { insights: false } });
  try {
    const res = await request(app).get('/api/overview');
    expect(res.body.enabled).toBe(false);
    expect(res.body.tokens).toBeUndefined();
  } finally {
    await request(app).post('/api/config').send({ features: { insights: true } });
  }
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest server/routes/overview.test.js`
Expected: FAIL — 404 (route not mounted).

- [ ] **Step 3: Write `server/routes/overview.js`**

```js
const express = require('express');
const { parseAllSessionsCached } = require('../parsers/sessionsCached');
const { loadClaudeJson } = require('../parsers/claudeJson');
const {
  computeSummary, computeStreak, xpFor, levelFor, xpForLevel, computeAchievements,
} = require('../aggregate');
const { mergeModels, mergeTools, topModel, dailyTokens, activeDays, titleForLevel } = require('../overview/aggregate');
const { countIdeas, countAutomations } = require('../overview/inventory');
const { costForModels } = require('../data/pricing');
const { isFeatureEnabled } = require('../state/config');
const { CLAUDE_HOME, CLAUDE_PROJECTS, CLAUDE_JSON_PATH } = require('../lib/paths');

const router = express.Router();

router.get('/', async (req, res) => {
  if (!isFeatureEnabled('insights')) return res.json({ enabled: false });

  const sessions = await parseAllSessionsCached(CLAUDE_PROJECTS);
  const claudeJson = loadClaudeJson(CLAUDE_JSON_PATH);
  const skillUsage = claudeJson.skillUsage || {};
  const distinctSkillsUsed = Object.keys(skillUsage).length;

  const xp = xpFor(sessions, distinctSkillsUsed);
  const level = levelFor(xp);
  const models = mergeModels(sessions);
  const tools = mergeTools(sessions);
  const summary = computeSummary(sessions);

  res.json({
    enabled: true,
    level,
    levelTitle: titleForLevel(level),
    xp,
    xpForNextLevel: xpForLevel(level + 1),
    sessions: summary.sessions,
    tokens: summary.tokens,
    activeDays: activeDays(sessions),
    streak: computeStreak(sessions),
    cost: { usd: costForModels(models), estimate: true },
    topModel: topModel(models),
    daily: dailyTokens(sessions, 14, Date.now()),
    tools,
    toolTotal: Object.values(tools).reduce((a, b) => a + b, 0),
    ideas: countIdeas(CLAUDE_HOME),
    automations: countAutomations(CLAUDE_HOME),
    achievements: computeAchievements({
      sessions,
      distinctSkillsUsed,
      distinctProjects: new Set(sessions.map((s) => s.projectDir)).size,
    }),
  });
});

module.exports = router;
```

- [ ] **Step 4: Mount it in `server/index.js`**

Add beside the other router requires:

```js
const overviewRouter = require('./routes/overview');
```

Add beside the other `/api/*` mounts (after `express.json()`, before the static/catch-all):

```js
app.use('/api/overview', overviewRouter);
```

- [ ] **Step 5: Run the full backend suite**

Run: `npx jest`
Expected: PASS (all suites)

- [ ] **Step 6: Commit**

```bash
git add server/routes/overview.js server/routes/overview.test.js server/index.js
git commit -m "feat: add /api/overview with level, cost, model share and inventory"
```

---

### Task 6: Overview stylesheet

**Files:**
- Modify: `frontend/src/styles/atlas.css` — append the OVERVIEW/BENTO block

**Interfaces:**
- Produces the classes Task 7 uses: `.bento`, `.tile`, `.tile .k`, `.tile .v`, `.tile .sub`, `.tile.hero`, `.lvl`, `.xpbar`, `.tile.wide2`, `.tile.wide3`, `.tile.wide7`, `.spark`, `.mini-donut`, `.ach`, `.achstrip`, `.badge`, `.badge.locked`, `.badge.new`, `@keyframes shimmer`.

**Note on testing:** CSS is not unit-tested (jsdom does not apply stylesheets) — a passing `vite build` plus Task 8's live check is the verification. Do not add an assertion-free test.

- [ ] **Step 1: Copy the OVERVIEW CSS from the prototype**

Open `docs/design/atlas-prototype.html`. Copy its entire `/* ============ OVERVIEW / BENTO ============ */` block **verbatim** — from the `.bento{...}` rule through the `@keyframes shimmer{...}` rule — and append it to `frontend/src/styles/atlas.css`, after the existing BOARD block. Do not copy the PROJECTS / SKILLS / SETTINGS blocks. Do not modify any value.

- [ ] **Step 2: Verify the build**

Run: `cd frontend && npx vite build`
Expected: succeeds, no CSS errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/styles/atlas.css
git commit -m "feat: add Atlas overview bento stylesheet"
```

---

### Task 7: Overview screen

**Files:**
- Modify: `frontend/src/api.js` — add `fetchOverview`
- Modify: `frontend/src/screens/Overview.jsx` — replace the stub
- Create: `frontend/src/screens/Overview.test.jsx`

**Interfaces:**
- Consumes: `fetchOverview()`; the `/api/overview` shape from Task 5; `CountUp` from `../motion/primitives`; the CSS from Task 6.
- Produces: default export `Overview`.

- [ ] **Step 1: Add the API client function to `frontend/src/api.js`**

Append (reusing the existing `getJson`/`BASE`):

```js
export function fetchOverview() {
  return getJson(`${BASE}/overview`);
}
```

- [ ] **Step 2: Write the failing test**

```jsx
// frontend/src/screens/Overview.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import Overview from './Overview';

const DATA = {
  enabled: true,
  level: 24, levelTitle: 'Architect', xp: 2400, xpForNextLevel: 4000,
  sessions: 284, tokens: 2500000000, activeDays: 47, streak: 12,
  cost: { usd: 391.2, estimate: true },
  topModel: { id: 'claude-sonnet-5', share: 0.71 },
  daily: [{ date: '2026-07-01', tokens: 10 }, { date: '2026-07-02', tokens: 40 }],
  tools: { Bash: 40, Read: 2 }, toolTotal: 42,
  ideas: { plans: 20, specs: 11, total: 31 },
  automations: { hooks: 5, tasks: 2, total: 7 },
  achievements: [
    { id: 'night_owl', name: 'Night Owl', description: 'before 5am', unlocked: true },
    { id: 'shipper', name: 'Shipper', description: '5 shipped', unlocked: false },
  ],
};

function mock(body) {
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(body) }));
}

test('renders level, title, headline stats and achievements', async () => {
  mock(DATA);
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument());
  expect(screen.getByText('Architect')).toBeInTheDocument();
  expect(screen.getByText('Night Owl')).toBeInTheDocument();
  expect(screen.getByText('Shipper')).toBeInTheDocument();
  expect(screen.getByText(/\$391/)).toBeInTheDocument();
  expect(screen.getByText('claude-sonnet-5')).toBeInTheDocument();
});

test('shows the disabled state when the feature is off', async () => {
  mock({ enabled: false });
  render(<MotionProvider initialLevel="off"><Overview /></MotionProvider>);
  await waitFor(() => expect(screen.getByText(/turned off in Settings/i)).toBeInTheDocument());
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `cd frontend && npx vitest run src/screens/Overview.test.jsx`
Expected: FAIL — the stub renders no stats.

- [ ] **Step 4: Replace `frontend/src/screens/Overview.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { fetchOverview } from '../api';
import { CountUp } from '../motion/primitives';

function fmtTokens(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1);
  if (n >= 1e6) return (n / 1e6).toFixed(1);
  return String(n);
}
function tokenUnit(n) {
  return n >= 1e9 ? 'B' : n >= 1e6 ? 'M' : '';
}

function Spark({ daily }) {
  const max = Math.max(1, ...daily.map((d) => d.tokens));
  const pts = daily.map((d, i) => {
    const x = daily.length > 1 ? (i / (daily.length - 1)) * 200 : 0;
    const y = 40 - (d.tokens / max) * 34;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = pts[pts.length - 1] || '0,40';
  const [lx, ly] = last.split(',');
  return (
    <svg className="spark" viewBox="0 0 200 40" preserveAspectRatio="none">
      <defs>
        <linearGradient id="ovg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--teal)" stopOpacity=".45" />
          <stop offset="1" stopColor="var(--teal)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.join(' ')} L200,40 L0,40 Z`} fill="url(#ovg)" />
      <polyline points={pts.join(' ')} fill="none" stroke="var(--teal)" strokeWidth="2" />
      <circle cx={lx} cy={ly} r="3" fill="var(--teal)" />
    </svg>
  );
}

export default function Overview() {
  const [d, setD] = useState(null);
  useEffect(() => { fetchOverview().then(setD).catch(() => setD(null)); }, []);

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Mission control</div>
        <h1>Overview</h1>
        <p>Everything you've built — usage, momentum, and what you've unlocked.</p>
      </div>
    </div>
  );

  if (!d) return <>{head}<p className="mut">Reading your history…</p></>;
  if (d.enabled === false) return <>{head}<p className="mut">Insights are turned off in Settings.</p></>;

  const pct = d.xpForNextLevel ? Math.min(100, Math.round((d.xp / d.xpForNextLevel) * 100)) : 100;
  const unlocked = d.achievements.filter((a) => a.unlocked);
  const topTools = Object.entries(d.tools).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);

  return (
    <>
      {head}
      <div className="bento">
        <div className="tile hero">
          <div className="k">Builder level</div>
          <div className="lvl">
            <span className="big num"><CountUp value={d.level} /></span>
            <div style={{ paddingBottom: 8 }}>
              <div style={{ fontWeight: 700 }}>{d.levelTitle}</div>
              <div className="sub" style={{ margin: 0, color: 'var(--faint)' }}>
                {Math.max(0, d.xpForNextLevel - d.xp).toLocaleString()} XP to Lv {d.level + 1}
              </div>
            </div>
          </div>
          <div className="xpbar"><i style={{ width: `${pct}%` }} /></div>
          <div className="row">
            <div><div className="k">Sessions</div><b className="num"><CountUp value={d.sessions} /></b></div>
            <div><div className="k">Active days</div><b className="num"><CountUp value={d.activeDays} /></b></div>
            <div><div className="k">Est. cost</div><b className="num" title="Estimated from token counts — not a billed amount">${d.cost.usd.toFixed(0)}</b></div>
          </div>
        </div>

        <div className="tile wide7 ach">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="k">Achievements · {unlocked.length} of {d.achievements.length} unlocked</div>
          </div>
          <div className="achstrip">
            {/* NOTE: no badge is marked `.new`. computeAchievements has no unlock
                timestamps, so we cannot know which is newest — labelling an
                arbitrary one "NEW" would be fabricated state. Restore the `.new`
                highlight only once achievements carry a real `unlockedAt`. */}
            {d.achievements.map((a) => (
              <div key={a.id} className={`badge${a.unlocked ? '' : ' locked'}`}>
                <div className="ic">{a.unlocked ? '★' : '☆'}</div>
                <div>
                  <div className="nm">{a.name}</div>
                  <div className="ds">{a.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="tile wide2">
          <div className="k">Tokens</div>
          <div className="v">{fmtTokens(d.tokens)}<small>{tokenUnit(d.tokens)}</small></div>
          <Spark daily={d.daily} />
        </div>
        <div className="tile wide2">
          <div className="k">Streak</div>
          <div className="v"><CountUp value={d.streak} /><small>d</small></div>
          <div className="sub">{d.activeDays} active days</div>
        </div>
        <div className="tile wide3" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="mini-donut" style={{ '--p': Math.round((d.topModel ? d.topModel.share : 0) * 100) }}>
            <b>{Math.round((d.topModel ? d.topModel.share : 0) * 100)}%</b>
          </div>
          <div>
            <div className="k">Top model</div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{d.topModel ? d.topModel.id : '—'}</div>
          </div>
        </div>

        <div className="tile wide3"><div className="k">Ideas discussed</div><div className="v"><CountUp value={d.ideas.total} /></div><div className="sub">{d.ideas.plans} plans · {d.ideas.specs} specs</div></div>
        <div className="tile wide3"><div className="k">Automated</div><div className="v"><CountUp value={d.automations.total} /></div><div className="sub">{d.automations.hooks} hooks · {d.automations.tasks} tasks</div></div>
        <div className="tile wide3"><div className="k">Tool calls</div><div className="v"><CountUp value={d.toolTotal} /></div><div className="sub">{topTools.join(' · ') || '—'}</div></div>
        <div className="tile wide3"><div className="k">Sessions</div><div className="v"><CountUp value={d.sessions} /></div><div className="sub">streak {d.streak}d</div></div>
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
git add frontend/src/api.js frontend/src/screens/Overview.jsx frontend/src/screens/Overview.test.jsx
git commit -m "feat: build the Atlas Overview bento screen on /api/overview"
```

---

### Task 8: Full-stack verification

**Files:**
- No new files — verifies Tasks 1–7 against real data.

- [ ] **Step 1: Run both suites**

Run: `npx jest` then `cd frontend && npx vitest run`
Expected: PASS both.

- [ ] **Step 2: Start the dev servers**

Run: `npm run dev`

- [ ] **Step 3: Verify Overview in the browser**

Open the Vite URL, press `1`. Confirm:
- The bento renders with a real level + title, an XP bar, and real sessions / active-days / cost.
- The achievements strip shows unlocked badges with the newest highlighted and locked ones dimmed.
- Tokens shows a real total with a drawn sparkline; top-model donut shows a real model id and share.
- Ideas, Automated and Tool-call tiles show real non-zero counts.
- Cost is presented as an estimate (hover title says so).
- No console errors.

- [ ] **Step 4: Sanity-check the cost estimate**

Run: `curl -s http://localhost:4173/api/overview | python3 -m json.tool | head -30`
Confirm `cost.usd` is a plausible number and `cost.estimate` is `true`, and `topModel.id` is a real model id from your history.

- [ ] **Step 5: Commit the verified state**

```bash
git commit --allow-empty -m "chore: verify Atlas Overview against real Claude data"
```
