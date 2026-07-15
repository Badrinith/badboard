# Claude Dashboard v2 — Design

## Purpose

Grow the existing local dashboard (4 screens: Home, Wrapped, Character,
Collection) into a **feature-rich, high-motion, open-source Mac app** that
visualizes everything a person has built with Claude Code — token usage, cost,
projects built, skills unlocked, ideas discussed, things automated, pending
work, and live context composition — and ships as a double-clickable `.dmg`
that any Claude Code user can install and point at their own `~/.claude`.

This spec supersedes the scope of
`2026-07-15-claude-dashboard-design.md` (v1) and folds in the parked
`2026-07-15-cleanup-housekeeping-design.md` (done). It is the master design
for a multi-phase build; each phase gets its own implementation plan.

## Non-negotiable principles (carried from v1)

- **Read-only over `~/.claude`.** The app never writes, deletes, or modifies
  anything under `~/.claude` or inside the user's project repos.
- **Privacy first.** No raw conversation text is ever parsed for display or
  rendered on screen. Every metric is derived from *structure* — counts,
  timestamps, file names, token totals, tool/skill/plugin names, checkbox
  state, config keys. Topic/idea/automation labels come from directory names,
  file extensions, config files, and metadata only.
- **Generic / machine-agnostic.** No hardcoded user names or absolute paths.
  All roots resolve from `os.homedir()` and are overridable via env vars.
  A fresh install on any Mac shows real data with zero configuration.
- **Local only.** Server binds to `localhost`; no outbound network calls; no
  accounts, no API keys required to run.
- **Resilience.** Malformed/partial files are skipped, never fatal.

## New architectural pieces (shared across phases)

### App-owned state directory
The app gains its *own* writable home, separate from `~/.claude`:
`~/.claude-dashboard/` (overridable via `DASHBOARD_STATE_OVERRIDE`). It holds
user overrides only — never a copy of Claude data. Files:
- `board.json` — Kanban column + dismissal overrides (Phase 1)
- `project-status.json` — manual project status overrides (Phase 3)
- `config.json` — user settings: **feature toggles**, scan-root opt-outs,
  token target, theme, motion preference

### Feature toggles (user control)
Every screen and every heavy feature can be turned off from a **Settings**
menu. `config.json` carries a `features` map (e.g. `board`, `insights`,
`projects`, `context`, `automations`, `cost`, `fiveHourWindow`,
`vectorMap`) — all default **on**. Disabled screens are hidden from the nav
and their API routes short-circuit to an empty/disabled response so no work is
done. A global `motion` setting (`full` | `reduced` | `off`) lets users dial
animation down independently of the OS `prefers-reduced-motion` signal. This
keeps the app usable for people who want a lean view or are on slower machines.

### First write endpoints
v1 was pure GET. v2 adds a small, tightly-scoped write surface that only ever
touches `~/.claude-dashboard/`:
- `POST /api/board/override` — persist a card's column / dismissed state
- `POST /api/projects/override` — persist a project's manual status
- `POST /api/config` — persist user settings
Each validates that the resolved write path is inside the state dir and
rejects anything else.

### Bounded project scanning
Several phases need to read `.md` files *inside* project folders (not just
`~/.claude`). A shared `scanProjectDocs` helper:
- discovers candidate roots from session `cwd`s (dirs that still exist),
- reads only `*.md`, depth ≤ 3, size ≤ 512 KB,
- skips `node_modules`, `.git`, `build`, `dist`, `.next`, `Pods`, etc.,
- is fully read-only and honors a per-root opt-out list in `config.json`.

### Motion & design standard (cross-cutting)
The app should feel **informative and fun** — dense with real signal but never
a boring spreadsheet. A "funky", vibrant, gamified aesthetic: bold gradients,
glassy cards, playful iconography, glow/neon accents, tasteful micro-copy —
consistent with the existing mascot/Pokédex/RPG theme. Every screen leads with
a headline insight, then supports it with detail.

Every screen is held to a shared animation bar, implemented once as reusable
primitives in `frontend/src/motion/`:
- animated route/page transitions (enter/exit) via `AnimatePresence`,
- shared-layout morphs (`layoutId`) for cards that expand/detail,
- spring-physics hover/press on interactive cards,
- scroll-reveal (stagger children into view),
- count-up number tickers for all headline stats,
- animated chart draw-in and the context vector-map layout,
- celebratory flourish (confetti / burst) on unlock/complete events,
- honors both the OS `prefers-reduced-motion` and the app's own `motion`
  setting (full / reduced / off), downgrading to instant when either asks.

## Data dimensions & their structural sources

| Dimension | Source (structure only) |
|---|---|
| Tokens / cost / models | session `.jsonl` usage + a bundled model-pricing table |
| Tools used | `tool_use` blocks in assistant turns (names + counts) |
| Projects built | session `cwd`s + `scanProjectDocs` |
| Skills / plugins unlocked | `skillUsage`, `pluginUsage`, installed catalogs (have it) |
| Ideas discussed | `~/.claude/plans/*.md`, `docs/**/specs/*.md`, plan/spec titles + dates |
| Things automated | hooks in `settings.json`(+`.local`), scheduled tasks / cron files, `~/.claude/tasks/*.json` |
| Pending work | memory `.md`, plan `.md`, project `.md` checkboxes |
| Context window | most-recent session `.jsonl` reconstruction |
| Topics | project dir names + detected languages/frameworks (package.json, build.gradle, *.xcodeproj, requirements.txt, go.mod, etc.) + skills invoked |

## Phases

Each phase is independently shippable, TDD'd against fixtures, and verified in
the browser before being called done.

### Phase 1 — Board (agile / pending work)
Kanban screen: **Backlog · Next Up · In Progress · Done**.
- **Extraction** (new parsers): pending items from (a) memory `.md`
  (bullets/numbered lines under severity headings — 🔴🟠🟡🟢 or keywords
  *Blocking/Remaining/Pending/Next steps/Missing*; and checkbox lines),
  (b) `~/.claude/plans/*.md` checkboxes, (c) project `.md` via
  `scanProjectDocs`. Each item → `{ id (hash of file+normalized text), title,
  project, sourceFile, heading, severity, dueDate|null, checked }`.
- **Collapse rule:** a source file contributing > 5 checkbox items collapses
  into one expandable "checklist card" (e.g. "Dashboard plan — 78 steps") so
  done-but-unchecked plan boxes don't drown the board. Memory-derived
  severity items always render as individual cards.
- **Columns:** auto-assign checked→Done; blocker/high-severity or due ≤ 60d →
  Next Up; else Backlog. **In Progress is manual only.**
- **Interaction:** pointer-based drag between columns; dismiss card/file.
  Persist via `POST /api/board/override` → `board.json`. Source `.md` never
  modified. Project filter. Due-date chips turn red < 60 days.
- **API:** `GET /api/board`, `POST /api/board/override`.

### Phase 2 — Insights (usage analytics)
New screen (+ enrich Home/Wrapped where natural).
- **Cost:** per session/day/project via token totals × bundled per-model
  pricing table (`server/data/pricing.js`, versioned, clearly labeled
  "estimate"). Running daily/weekly/monthly totals.
- **Model breakdown:** which models by token share (from each turn's model id).
- **Tool breakdown:** most-invoked tools (Bash/Edit/Read/Agent/…) as a usage
  fingerprint.
- **Trend charts:** sessions / tokens / active-time by day/week/month.
  Lightweight dependency-free SVG charts (animated draw-in).
- **5-hour window:** rolling limit block (ccusage-style: anchored to first
  turn's hour, 5h span, resets on ≥5h gap) vs a user-set token target — mirror
  ClaudeMeter's proven math.
- **Topic tags:** structural inference per project (languages/frameworks +
  skills used), e.g. "KidDrop Android · Kotlin/Compose".
- **API:** `GET /api/insights` (extends summary), reuse cached sessions.

### Phase 3 — Projects
- Every project Claude has touched, with status **in-progress / completed /
  dormant** from a recency+frequency heuristic, **manually overridable**
  (persist to `project-status.json`).
- Per project: session count, tokens, cost, last active, detected stack,
  linked pending-item count (from Phase 1), linked ideas (Phase 5).
- **API:** `GET /api/projects` (extend), `POST /api/projects/override`.

### Phase 4 — Context Window + Vector Map
- Reconstruct the **most recent session's** context composition from its
  `.jsonl`: system prompt size, tool-schema size, per-file reads, conversation
  turns, cache-read vs cache-write tokens — as a historical snapshot,
  recomputed each load.
- **Vector map:** animated treemap / force-graph where each block is a real
  context contributor sized by token count and grouped/colored by type. Not ML
  embeddings — a spatial visual layout, fully local. Hover → token detail.
- A concise "how context works in the background" explainer alongside it.
- **API:** `GET /api/context`.

### Phase 5 — Automations & Ideas
New screen, two panels.
- **Things automated:** hooks (`settings.json` + `settings.local.json`, project
  + user scope), scheduled tasks / cron files, `~/.claude/tasks/*.json`
  background runs — each shown as name/trigger/scope/last-seen. No command
  bodies rendered beyond a short label.
- **Ideas discussed:** saved plans + spec/design docs as a timeline —
  title, project, date, and whether the idea became a plan (has a matching
  `plans/` entry) → a "idea → plan → shipped" funnel.
- **API:** `GET /api/automations`, `GET /api/ideas`.

### Phase 6 — Motion polish pass
Audit all screens against the motion standard; add route transitions,
count-ups, scroll-reveal, unlock flourishes, and reduced-motion fallbacks
uniformly. No new data — quality only.

### Phase 7 — Open-source preparation
- `README.md` (what it is, screenshots/GIFs, install, privacy statement,
  "point it at your own ~/.claude"), `LICENSE` (MIT unless told otherwise),
  `CONTRIBUTING.md` short, `.env.example`.
- Audit for any residual hardcoded paths / assumptions; ensure first-run with
  sparse data degrades gracefully (empty states, not crashes).
- **Settings screen** (`POST /api/config`): feature toggles (per-screen and
  per-heavy-feature on/off), motion level (full/reduced/off), token target,
  theme, and scan-root opt-outs. Toggling a feature off immediately hides its
  nav entry and stops its data work. This is the single control surface that
  makes the app comfortable for any user, not just power users.
- Root `npm start` builds the frontend and serves it from Express on one port.

### Phase 8 — Native menu-bar wrapper + DMG
- Swift menu-bar app (AppKit `NSStatusItem`, `LSUIElement`/`.accessory`, no
  dock icon), mirroring the ClaudeMeter pattern: on launch it starts the
  bundled Node server as a background child, shows status + an "Open
  Dashboard" item that opens `http://localhost:<port>` in the default browser,
  and stops the server on quit.
- Build script compiles with `-target arm64-apple-macos13.0` (the known
  `-10825` fix), assembles `.app`, ad-hoc codesigns, and produces a
  distributable **`.dmg`** via `hdiutil`.
- Node runtime strategy: document a required Node ≥ 18 (simplest, smallest
  DMG) for v1; note bundling `node` as a fallback if we later want zero
  prerequisites. End-to-end: `./build.sh` → `ClaudeDashboard.dmg`.

## Execution model

- **Planning/design** (this spec + the master implementation plan): highest
  reasoning model.
- **Implementation:** a subagent workflow builds phases 1–5 (each TDD'd,
  parallelizing independent parsers/screens), on cost-efficient models, with a
  review checkpoint between phases. Phases 6–8 run after, 8 last.

## Testing

Testing is a first-class deliverable of every phase, not an afterthought —
each phase is built test-first (TDD) and a phase is not "done" until its tests
pass *and* it has been verified live in the browser.

- **Backend parsers:** unit tests against small fixture files, including a
  malformed/partial case, asserting graceful skips and exact derived shapes.
- **Aggregation / pure logic** (cost, rarity, heuristics, collapse rule,
  5-hour-window math, context reconstruction): pure-function unit tests with
  hand-computed expected values; the 5-hour math cross-checked against
  ClaudeMeter's known-good behavior.
- **Write endpoints:** round-trip tests proving writes land only inside the
  state dir and any path outside it is rejected; and that a corrupt
  `config.json`/`board.json` falls back to defaults instead of crashing.
- **Feature toggles:** tests that a disabled feature hides its nav entry and
  that its API route short-circuits (does no scanning/parsing).
- **Each screen:** a frontend smoke test (renders with mocked API, asserts the
  headline insight appears) + real in-browser verification before the phase is
  called done.
- **Motion:** both the OS `prefers-reduced-motion` path and the app's
  `motion: 'off'` setting asserted to render content without animation.
- **Regression:** the full `npx jest` + `vitest run` suites stay green at the
  end of every phase; a phase that breaks an earlier suite isn't complete.
- **End-to-end (Phase 8):** the built `.dmg` is installed and launched, and the
  four-plus screens are confirmed to load against real `~/.claude` data.

## Out of scope (v2)

- Multi-machine aggregation (only this machine's `~/.claude`).
- True ML embeddings / any network/API calls.
- Any write access to `~/.claude` or to the user's project repos.
- Notarization / Apple Developer signing of the DMG (ad-hoc only for v1;
  documented as a later step for public distribution).
