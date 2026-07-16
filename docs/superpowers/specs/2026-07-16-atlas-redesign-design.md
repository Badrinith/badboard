# Atlas — Redesign Spec

**Status:** approved 2026-07-16. Supersedes the *screens/UI* portions of
`2026-07-15-claude-dashboard-v2-design.md` (v2). The v2 spec's **principles,
backend architecture, state dir, feature toggles, testing bar and packaging
phases still stand** — only the screen set and visual identity change.

**Canonical visual reference:** `docs/design/atlas-prototype.html` — an
approved, working prototype of all five screens. It is the source of truth for
tokens, layout and markup. Read it before implementing any screen.

## Purpose

Rebuild the dashboard as **Atlas** — a neutral, agent-agnostic "mission control
for everything you build with AI agents". Not Claude-branded: it reads from
whichever agent(s) the user connects (Claude today; OpenAI Codex and Gemini
Antigravity via adapters). Open-source, installable by anyone.

## What changes from v2

- **Screens:** the v1 screens (Home, Wrapped, Character, Collection) are
  **removed**. The app is five screens: **Overview, Projects, Board, Skills,
  Settings**.
- **Identity:** a specific "observatory / instrument panel" design language
  (below), replacing the generic dark-indigo look.
- **Agent-agnostic:** an adapter layer replaces hardcoded `~/.claude` reads.
- **Retained unchanged:** read-only guarantee, `~/.claude-dashboard/` state dir,
  sandboxed writes, feature toggles, `/api/board`, `/api/config`, all backend
  scanners/parsers, and the TDD/verification bar.

## Design language (from the approved prototype)

**Concept:** an instrument panel. Calm, data-forward, precise. Amber is
reserved for what is *live / you*; teal is the data workhorse; monospace is the
"instrument voice" for every number, label, and path.

**Tokens** (exact values live in `docs/design/atlas-prototype.html` `:root`):
- Ground/panels: `--ink #0A0E12`, `--panel #0F151A`, `--elev #151D23`,
  `--elev2 #1A242B`; hairlines `--line #1E2A31`, `--line2 #2A3942`.
- Text: `--text #E7EEF2`, `--dim #8F9DA8`, `--faint #586771` (teal-biased greys).
- Accent (used sparingly): `--amber #F5B33F`. Data: `--teal #37C9C0`.
- Semantic: `--good #4ADE80`, `--warn #FB923C`, `--crit #F4547E`.
- Agent tints: `--claude #F5B33F`, `--codex #5EE6A8`, `--gemini #8B93FF`.
- Type: `--sans` (system grotesque, tight tracking, heavy display weights);
  `--mono` for all numerals/labels/paths, with `font-variant-numeric:
  tabular-nums`.
- Radius `--r 14px`; easing `--e cubic-bezier(.22,1,.36,1)`.

**Theming:** dark is the primary world; a light token set exists and the app
honours `prefers-color-scheme` plus an explicit `data-theme` override. Both
themes must stay legible — style through tokens only.

**Motion:** reuse the existing `frontend/src/motion/` primitives. Screen change
= fade + rise; count-ups on headline numbers; a single live pulse on the active
agent and 5-hour gauge; one-time shimmer on the newest achievement; subtle card
lift, and a gentle 3D tilt reserved for project cards only. Honour
`prefers-reduced-motion` and the app's own `motion` setting (full/reduced/off).

## Shell

Persistent across all screens:
- **Nav rail (left, 230px):** brand, then Overview / Projects / Board / Skills /
  Settings with keyboard shortcuts `1`–`5`; profile at the foot. Active item
  gets an amber edge marker.
- **Top bar:** **agent switcher** (Claude / Codex / Gemini — the plug-and-play
  identity), 5-hour usage gauge, ⌘K command hint, theme toggle.
- Screens hidden by a feature toggle disappear from the nav.

## Screens

### 1. Overview
Bento grid, tiles sized by importance:
- Hero: builder level + title + XP bar + sessions / active days / est. cost.
- **Achievements** strip with the newest unlocked one highlighted (amber glow,
  NEW tag, shimmer) and locked ones dimmed.
- Tiles: tokens (+ area sparkline with emphasised endpoint), streak, top model
  (donut + split), ideas discussed, things automated, tools/session, projects
  touched.

### 2. Projects
Card grid; each card carries **one or two device thumbnails** (a stylised
preview per project type), app icon, name, path (mono), status chip
(shipped/prep/building/reference), stack chips, a progress bar, and the
**agent that built it** (tinted dot). Cards tilt subtly to the cursor.

### 3. Board
The existing Kanban, restyled to Atlas: Ideas / Prep / Building / Shipped,
column accent stripes, severity, due chips, agent dots. Backed by the existing
`/api/board` + override persistence — no backend change.

### 4. Skills
Split view: a **constellation map** (canvas) of skills as nodes sized by use,
coloured by family (superpowers / anthropic / product / design) with links
between related skills; beside it a **ranked "most used" list** with usage bars,
family dot, count, and where each was used.

### 5. Settings
The customisation and plug-and-play surface:
- **Agents:** connection rows per agent (Claude connected; Codex, Gemini
  connect) plus "Add adapter" for any agent with local logs.
- **Screens:** show/hide toggle per screen and per heavy feature.
- **Appearance:** theme (dark/light/auto), accent swatch, motion level.
- Footer note: Atlas only ever reads agent logs; overrides live in the app's own
  state dir.

## Agent adapter model

Each agent is a read-only adapter over its local logs, resolved behind one
interface so screens never know which agent they're reading:
- `id`, `label`, `tint`, `detect()` (are its paths present?), `roots()`,
  `parseSessions()`, and capability flags.
- Claude adapter wraps today's `~/.claude` / `~/.claude.json` readers.
- Codex (`~/.codex/sessions`) and Gemini (`~/.gemini/history`) ship as declared
  adapters that report "not connected" until their paths exist.
- `GET /api/agents` lists adapters + connection state; the switcher selects the
  active one; unknown/absent agents degrade to an empty state, never a crash.

## Build phases

Each phase is TDD'd and verified live in the browser before it is called done.

- **A — Design system + shell + Board restyle.** Tokens, shell (rail, top bar,
  agent switcher UI, theme toggle), nav with `1`–`5`, screen routing; Board
  moved into the new design. Removes the four v1 screens. Proves the shell
  against the existing backend.
- **B — Overview** (+ `/api/overview` aggregation).
- **C — Projects** (+ `/api/projects` enrichment: stack detection, status,
  agent attribution, thumbnail kind).
- **D — Skills** (+ `/api/skills` enrichment: families, graph links, used-in).
- **E — Settings** wired to `/api/config` (toggles, theme, accent, motion).
- **F — Agent adapter layer** + `/api/agents` (make plug-and-play real).
- **G — Open-source prep** (README, LICENSE, screenshots, empty states) and the
  **menu-bar wrapper + DMG** (from v2 phases 7–8).

## Out of scope

- Writing to any agent's data. Network calls. ML embeddings.
- Real project screenshots in phase C (stylised previews stand in).
