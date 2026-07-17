# Claude Dashboard / Atlas — Handover

**Last updated:** 2026-07-17
**State:** healthy. Backend 98 tests / 26 suites, frontend 46 tests / 13 files, build all green. Nothing known broken.

## TL;DR — where things stand

- **`main`** = Foundation + Board + the full **Atlas shell** + **Phase B (Overview)** +
  **Phase C (Projects)** + **Phase D (Skills)** + **Phase E (Settings)** — all merged and
  verified live against real `~/.claude` data.
- **No feature branch in progress.** Working tree clean. Next up: **Phase F (agent adapters)**.
- There are **no known failing tests and no known broken behaviour.** The open items below are
  logged minors and unfinished work, not bugs.

## Run it

```bash
cd ~/ClaudeDashboard
npm run dev          # backend :4173, Vite :5173
npm test              # backend suite (from repo root, runs jest)
cd frontend && npx vitest run   # frontend suite
npm --prefix frontend run build # production build check
```

Press `1`–`5` in the app to move between screens. Moon icon (top-right) toggles dark/light.

## Architecture (quick map)

- `server/lib/paths.js` — read-only roots (`~/.claude`), env-overridable (`CLAUDE_HOME_OVERRIDE`,
  `CLAUDE_JSON_OVERRIDE`).
- `server/lib/statePaths.js` + `server/state/store.js` — the ONLY writable location,
  `~/.claude-dashboard/` (`DASHBOARD_STATE_OVERRIDE`). Every write is path-sandboxed.
- `server/state/config.js` — user config + **feature toggles** (`board`, `insights`, `projects`,
  `skills`, `context`, `automations`, `cost`, `fiveHourWindow`, `vectorMap` — all default on) +
  `motion` level + `theme` + `tokenTarget`.
- `server/parsers/sessions.js` — session JSONL → `{tokens, models, tools, filePaths, skills}`.
  `models` = per-model token splits (`<synthetic>` excluded); `tools` = tool_use counts; `filePaths`
  = absolute paths touched (Phase C); `skills` = `{skillId: count}` from `Skill` tool_use blocks
  (Phase D).
- `server/projects/discover.js` — touched-file → project-root discovery (`.git`-first, memoized
  per-request via `clearRootCache()`). Real projects, not session `cwd` (which is useless — users
  run Claude from `$HOME`).
- `server/skills/family.js` + `server/skills/enrich.js` — skill family derivation (`id` prefix
  before `:`, else `personal`), co-occurrence links (`buildSkillLinks`), and `usedIn` project
  attribution (`attachEnrichment`, reuses `discoverProjects`).
- `server/data/pricing.js` — real Anthropic per-model pricing, `costForModels()`. Cost is always
  `{usd, estimate:true}` — never a billed amount.
- `server/overview/`, `server/board/*` — aggregation for those two screens.
- `frontend/src/styles/atlas.css` — the whole design token system (ported verbatim from the
  prototype, section by section, one phase at a time).
- `frontend/src/shell/` — NavRail, TopBar, AgentSwitcher. `frontend/src/motion/` — motion
  primitives (`useMotionLevel`).
- `frontend/src/screens/skills/` — `layout.js` (pure, deterministic constellation-map math:
  `computeLayout`, `colorForFamily`, `radiusFor`, `shortName`) + `SkillMap.jsx` (SVG render, not
  canvas — see below).
- `docs/design/atlas-prototype.html` — **canonical visual reference.** Copy CSS/markup from it
  verbatim; only deviate where the prototype used `<canvas>`/JS drawing with no CSS equivalent
  (documented inline each time it happens).

## Specs & plans (read in this order)

1. `docs/superpowers/specs/2026-07-16-atlas-redesign-design.md` — the approved Atlas design (5
   screens: Overview / Projects / Board / Skills / Settings).
2. `docs/superpowers/plans/2026-07-17-atlas-phase-b-overview.md` — Phase B, done.
3. `docs/superpowers/plans/2026-07-17-atlas-phase-c-projects.md` — Phase C, done.
4. `docs/superpowers/plans/2026-07-17-atlas-phase-d-skills.md` — Phase D, done.
5. `docs/superpowers/plans/2026-07-17-atlas-phase-e-settings.md` — Phase E, done.
6. `.superpowers/sdd/progress.md` — the durable-within-session progress ledger (**gitignored** —
   do not rely on it surviving a session; this file is the actual cross-session record).

## RESUME HERE — Phase F (agent adapter layer + `/api/agents`)

Not started. Per the spec (`docs/superpowers/specs/2026-07-16-atlas-redesign-design.md`,
"Agent adapter model"): each agent is a read-only adapter over its local logs behind one
interface — `id`, `label`, `tint`, `detect()` (paths present?), `roots()`, `parseSessions()`,
capability flags. The Claude adapter wraps today's `~/.claude` readers; Codex
(`~/.codex/sessions`) and Gemini (`~/.gemini/history`) ship as declared adapters reporting
"not connected" until their paths exist. `GET /api/agents` lists adapters + connection state;
the TopBar switcher (decorative today, state lives in `App.jsx`'s `agent` useState) selects the
active one; absent agents degrade to empty states, never a crash.

Before writing the plan, verify real data: does `~/.codex` or `~/.gemini` exist on this machine
(probably not — design the "not connected" path as the DEFAULT experience, not the edge case)?
And decide how the active agent propagates: query param on every route vs. a server-side
"active adapter" setting. Settings' Agents section (Phase E) shows "Ships in Phase F" tags on
Codex/Gemini rows — Phase F replaces those with real detect() state.

## What Phase E wired (2026-07-17)

- Screen show/hide toggles are LIVE: `features.{insights,projects,board,skills}` drive
  NavRail visibility; hint numbers are stable per-screen (position in unfiltered `SCREENS`);
  `1`–`5` skips disabled screens; active-screen fallback to first enabled. The Phase A
  hint-desync known issue is FIXED.
- `features.cost` is LIVE end-to-end: off → `/api/overview` returns `cost: null`,
  `/api/projects` per-project `cost: null`, both screens hide the figures.
- `accent` config key: applied as inline `--amber` on the root; REMOVED (not set) at the
  default `#F5B33F` so the light theme's own amber keeps working. 5 swatches, verbatim
  prototype hexes.
- `motion` config: persisted server-side, applied via `useMotionLevel().setLevel` on load and
  after every save.
- `theme` stays localStorage-only (`useTheme`, single instance in App) — the server-side
  `theme` config key is deliberately unused (commented in `server/state/config.js`).
- Screens all receive `config`/`onSaveConfig`/`themeMode`/`onThemeMode` props; only Settings
  uses them.

## Open items (logged, none blocking)

**Decisions waiting on you**
- **Board column labels.** Reverted to Backlog / Next Up / In Progress / Shipped because the Atlas
  labels (Ideas/Prep/Building/Shipped) didn't match what the auto-assignment actually means —
  "Maps API key…" is not an *idea*. One-line change in `frontend/src/screens/Board.jsx`
  (`COLUMNS`) if you'd rather change the assignment *rules* instead.

**Known gaps (deliberate, not bugs)**
- **Achievements have no `unlockedAt`**, so nothing can know which is "newest". The design's NEW
  highlight is deliberately omitted rather than labelling an arbitrary badge NEW (fabricated
  state). Restore `.badge.new` only once real unlock timestamps exist.
- **Settings save failures are silent** — `handleSaveConfig` swallows errors; a failed POST just
  snaps the control back. Fine for a co-located local server; add a toast if it ever bites.
- **Seg buttons / accent swatches lack ARIA selected-state** (`aria-pressed`) — the `.tog`
  switches are proper `role="switch"`, but Theme/Motion/Accent selection is visual-only for
  screen readers.
- **The `1`–`5` keyboard guard (skips disabled screens) has no unit test** — verified live only.
- **`key={active}` remounts screens** on every nav → each screen refetches on every visit. Spec-
  mandated; revisit if it bites at scale. (Also why cost-toggle changes show up on next visit
  without extra wiring.)
- **Board assembly has no caching** — re-walks and re-parses every `.md` on each `GET /api/board`.
  The mtime cache pattern already exists in `server/cache.js`; reuse it if this gets slow.
- **Skill constellation map palette caps at 6 distinct colors** (`frontend/src/screens/skills/
  layout.js` `PALETTE`) — the 7th+ family in a real history reuses an earlier color. Not hit by
  real data yet (max seen: 4 families), but a documented ceiling, not a bug.
- **`colorForFamily(family)` single-arg call** (no second `allFamilies` arg) falls back to a hash
  of the name alone, which can disagree with the index-based color used when the full family list
  IS passed (as every production call site does). Only matters if a future caller invokes it
  single-arg expecting map/list-consistent colors — don't do that; always pass the family list.

**Minor / cosmetic**
- Unused catch bindings in `server/board/sources.js`.
- `deepMerge` (`server/state/config.js`) lacks an `!Array.isArray(base[k])` guard (latent only).
- `parseDueDate` has no calendar-range validation ("Aug 45" → "2026-08-45"); `autoColumn`'s NaN
  guard makes it inert.
- Flat (non-hierarchical) heading-severity tracking in `pendingItems.js`.
- `Board.test.jsx` motion-off test is a render smoke test — it wouldn't catch a regression.
- Skill map node labels vertically near the bottom edge of the viewBox (`y` close to 90) can be
  marginally clipped by `.skmap{overflow:hidden}` — cosmetic, not hit visibly on real data.

## Roadmap after Phase E

F: agent-adapter layer + `/api/agents` (makes the Claude/Codex/Gemini switcher functional — it's
decorative UI only today) · G: open-source prep (README, LICENSE, screenshots, empty-state audit,
Settings-driven scan-root opt-outs) + native menu-bar wrapper + DMG build script. Details in the
Atlas redesign spec.

## Ground rules that must not regress

- **Read-only** over `~/.claude` and all project repos. Only ever write to `~/.claude-dashboard/`.
- Privacy: derive from structure only — never parse or display conversation text.
- Plain JS/JSX, no TypeScript. Style only through Atlas tokens; never hardcode a hex in a
  component. Copy CSS from `docs/design/atlas-prototype.html` verbatim; document any deviation
  inline (e.g. canvas→SVG/CSS reinterpretation) rather than silently inventing values.
- No new npm dependencies without a strong reason — this app installs and runs entirely locally.
- Every phase is TDD and is not "done" until verified live in the browser against real
  `~/.claude` data — mock/prototype assumptions have been wrong at every single phase so far
  (XP scale, project discovery method, skill color palette collisions), so this step is load-
  bearing, not ceremony.
