# Claude Dashboard / Atlas — Handover

**Last updated:** 2026-07-17
**State:** healthy. Backend 96 tests / 26 suites, frontend 36 tests / 12 files, build all green. Nothing known broken.

## TL;DR — where things stand

- **`main`** = Foundation + Board + the full **Atlas shell** + **Phase B (Overview)** +
  **Phase C (Projects)** + **Phase D (Skills)** — all merged and verified live against real
  `~/.claude` data.
- **No feature branch in progress.** Working tree clean. Next up: **Phase E (Settings)**.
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
5. `.superpowers/sdd/progress.md` — the durable-within-session progress ledger (**gitignored** —
   do not rely on it surviving a session; this file is the actual cross-session record).

## RESUME HERE — Phase E (Settings screen)

Not started. Per the spec: wires the *already-built* `/api/config` (feature toggles, motion,
theme, tokenTarget) into a real UI — agent connection rows (Claude connected; Codex/Gemini show
"not connected" until Phase F builds real adapters), per-screen show/hide toggles, appearance
(theme/accent/motion). `frontend/src/screens/Settings.jsx` is currently a stub.

Recommended approach, matching the pattern used for B/C/D: before writing the plan, check what
`GET /api/config` / `POST /api/config` actually return today (`server/routes/config.js`,
`server/state/config.js`) against this file's `DEFAULT_CONFIG.features` list above — it's already
real data, no "verify against real data" surprises expected here since Settings reads Atlas's own
state rather than parsing `~/.claude`, but confirm anyway before locking task briefs.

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
- **NavRail keyboard-hint desync (bites once Phase E ships screen toggles).** `NavRail` numbers
  hints from the *filtered* screen list; `App` binds `1`–`5` to the *unfiltered* `SCREENS`. Dormant
  today (`enabled` isn't passed anywhere yet). The moment Settings' show/hide toggles actually hide
  a middle screen, the shown hint and the shortcut will disagree. Decide: stable per-screen hints,
  or index the filtered list in both places, **before** wiring the Screens section of Settings.
- **`key={active}` remounts screens** on every nav → each screen refetches on every visit. Spec-
  mandated; revisit if it bites at scale.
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

## Roadmap after Phase D

E: Settings (wires the existing `/api/config` toggles, motion, theme, accent into real UI) ·
F: agent-adapter layer + `/api/agents` (makes the Claude/Codex/Gemini switcher functional — it's
decorative UI only today) · G: open-source prep (README, LICENSE, screenshots, empty-state audit)
+ native menu-bar wrapper + DMG build script. Details in the Atlas redesign spec.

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
