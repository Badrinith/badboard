# Claude Dashboard — Design

## Purpose

A local, playful, gamified web dashboard that visualizes the user's Claude Code
activity: sessions, token usage, skills, plugins/connectors, and projects. All
data is read from files already on disk (`~/.claude/`, `~/.claude.json`) —
nothing is sent anywhere, nothing requires new accounts or APIs.

## Stack

- **Backend:** Node.js + Express. Serves a small JSON API and the built
  frontend. Binds to `localhost` only.
- **Frontend:** React (Vite), Tailwind CSS, Framer Motion for animation.
- Single repo, one `npm install && npm run dev` to start.

Rationale: the four screens (recap carousel, XP bar fills, card flips, a
reactive mascot) are animation- and interaction-heavy. React + Framer Motion
makes that tractable without hand-rolling DOM animation logic. One JS runtime
keeps the dev loop simple.

## Data sources

| Source | Path | Used for |
|---|---|---|
| Session transcripts | `~/.claude/projects/**/*.jsonl` | sessions, token usage (input/output/cache), tool-call counts, timestamps, per-project activity |
| Account/usage state | `~/.claude.json` | `skillUsage`, `pluginUsage`, per-project config |
| Installed plugins/skills catalog | `~/.claude/plugins/installed_plugins.json`, marketplace caches | full list of *available* skills/plugins (needed to compute "uncaught" cards) |
| Custom skills | `~/.claude/skills/` | user-authored skills |
| Background tasks | `~/.claude/tasks/*.json` | background agent runs |
| Saved plans | `~/.claude/plans/*.md` | plan-mode outputs |

## Caching strategy

Transcripts total ~300MB+ and grow over time. Re-parsing everything on every
request would make "live-ish" refresh feel slow. The backend keeps an
in-memory computed-stats cache keyed by each source file's mtime; a request
only re-parses files that changed since the last computation. First load may
take a few seconds; subsequent loads are near-instant as long as the server
process stays warm.

## API

- `GET /api/summary` — aggregate totals (sessions, tokens, active days, top skill/project)
- `GET /api/skills` — per-skill usage counts + full catalog (for caught/uncaught)
- `GET /api/projects` — per-project session counts, token usage, last-active date
- `GET /api/timeline` — chronological session list for the Wrapped/recap view

## Screens

### 1. Home (Companion)
Landing screen. A mascot reacts to recent activity (energized if used today,
dozing after several inactive days) via simple rule-based state (no ML). A
compact stats strip sits below it: today/this-week totals, streak count.

### 2. Wrapped (Recap)
Full-bleed, swipeable stat cards (Framer Motion carousel): total tokens,
top skill, most-active project, longest session, busiest day, etc. Toggle
between "this month" and "all time."

### 3. Character (RPG sheet)
- **Level + XP bar:** XP = weighted sum of session count, distinct skills
  used, and tokens/1000 (constants live in one config file so they're easy to
  retune). Level thresholds are simple geometric steps.
- **Achievement badges:** rule-based, computed from the aggregated data —
  e.g. "Skill Collector" (10+ distinct skills used), "Night Owl" (session
  started after midnight local time), "Polyglot" (active in 3+ project
  directories), "Marathoner" (single session > 4 hours).
- **Quest log:** projects listed with a status derived from recency (active /
  dormant / archived) and session count.

### 4. Collection (Pokédex)
Grid of cards, one per installed skill/plugin/connector. "Caught" (ever
invoked — pulled from `skillUsage`/`pluginUsage`) cards show real usage
stats and a rarity tier based on frequency; "uncaught" (installed but never
used) cards render greyed out. Doubles as a nudge toward unused capabilities.

## Privacy & error handling

- Only metadata is rendered by default — counts, timestamps, tool/skill
  names. Raw conversation text is never displayed on-screen, since
  transcripts may contain sensitive content.
- Malformed or partial JSONL lines are skipped, not fatal.
- First-run-with-no-data and very-large-file parsing show a loading state
  rather than blocking the UI thread.

## Testing

- Backend parsers get unit tests against small fixture JSONL files, including
  one with a deliberately malformed line, to confirm graceful skipping.
- After implementation, the dev server is started and each of the four
  screens is actually viewed in a browser before the work is called done.

## Out of scope (for this iteration)

- Multi-machine aggregation (only this machine's `~/.claude` is read).
- Historical trend charts beyond what the four screens need.
- Any write access to `~/.claude` — this dashboard is strictly read-only.
