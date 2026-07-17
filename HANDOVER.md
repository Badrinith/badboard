# Claude Dashboard / Atlas — Handover

**Last updated:** 2026-07-17
**State:** healthy. Backend 57 tests, frontend 15 tests, build all green. Nothing is broken.

## TL;DR — where things stand

- **`main`** = Foundation + Board + the full **Atlas shell**, all merged and verified live.
- **`feature/atlas-overview`** = Phase B in progress. **1 of 8 tasks done.** Working tree clean.
- There are **no known failing tests and no known broken behaviour.** The open items below are
  logged minors and unfinished work, not bugs.

## Run it

```bash
cd ~/ClaudeDashboard
npm run dev          # backend :4173, Vite :5173
npx jest             # backend suite (from repo root)
cd frontend && npx vitest run   # frontend suite
```

Press `1`–`5` in the app to move between screens. Moon icon (top-right) toggles dark/light.

## Architecture (quick map)

- `server/lib/paths.js` — read-only roots (`~/.claude`), env-overridable.
- `server/lib/statePaths.js` + `server/state/store.js` — the ONLY writable location,
  `~/.claude-dashboard/` (`DASHBOARD_STATE_OVERRIDE`). Every write is path-sandboxed.
- `server/state/config.js` — user config + **feature toggles** (all default on) + `motion` level.
- `server/parsers/sessions.js` — session JSONL → `{tokens, models, tools, ...}`.
  `models` = per-model token splits (`<synthetic>` excluded); `tools` = tool_use counts.
- `server/lib/scanProjectDocs.js` — bounded, read-only `.md` scan (skips dot-dirs, CHANGELOGs).
- `server/board/*` — pending-item extraction → collapse → columns → assemble.
- `server/data/pricing.js` — **NOT YET BUILT** (Phase B Task 2).
- `frontend/src/styles/atlas.css` — the whole design token system (ported verbatim from the prototype).
- `frontend/src/shell/` — NavRail, TopBar, AgentSwitcher. `frontend/src/motion/` — motion primitives.
- `docs/design/atlas-prototype.html` — **canonical visual reference.** Copy CSS/markup from it.

## Specs & plans (read in this order)

1. `docs/superpowers/specs/2026-07-16-atlas-redesign-design.md` — the approved Atlas design (supersedes v2 screens).
2. `docs/superpowers/plans/2026-07-17-atlas-phase-b-overview.md` — **the live plan. Resume here.**
3. `.superpowers/sdd/progress.md` — the durable progress ledger (what's done, what was found).

## RESUME HERE — Phase B (Overview screen)

On branch `feature/atlas-overview`. Task 1 is committed (`866631a`).
**Tasks 2–8 remain, each fully specced with complete code in the plan:**

| # | Task | Status |
|---|------|--------|
| 1 | Parser captures models + tools | ✅ done, verified on real data |
| 2 | `server/data/pricing.js` + `costForModels` | ▢ next |
| 3 | `server/overview/aggregate.js` (mergeModels, topModel, dailyTokens, titleForLevel) | ▢ |
| 4 | `server/overview/inventory.js` (countIdeas, countAutomations) | ▢ |
| 5 | `GET /api/overview` route | ▢ |
| 6 | Overview bento CSS (copy from prototype) | ▢ |
| 7 | Overview screen component | ▢ |
| 8 | Live verification | ▢ |

Execute with `superpowers:subagent-driven-development`. Haiku handles the mechanical tasks
(complete code is in the briefs); use Sonnet for Task 5/7 (integration) and all reviews.

### Pricing is authoritative — do NOT re-guess it
From the bundled Anthropic catalogue (per 1M tokens): Fable 5 `$10/$50`, Opus 4.8/4.7/4.6 `$5/$25`,
Sonnet 5 `$3/$15`, Sonnet 4.6 `$3/$15`, Haiku 4.5 `$1/$5`. Cache writes = 1.25× input (5-min TTL),
cache reads = 0.1× input. **Cost must always be labelled an estimate, never a billed amount.**

## Open items (logged, none blocking)

**Decisions waiting on you**
- **Board column labels.** I reverted them to Backlog / Next Up / In Progress / Shipped because the
  Atlas labels (Ideas/Prep/Building/Shipped) didn't match what the auto-assignment actually means —
  "Maps API key…" is not an *idea*. One-line change back in `frontend/src/screens/Board.jsx`
  (`COLUMNS`) if you'd rather change the assignment *rules* instead.

**Known gaps (deliberate, not bugs)**
- **Achievements have no `unlockedAt`**, so nothing can know which is "newest". The design's NEW
  highlight is deliberately omitted rather than labelling an arbitrary badge NEW (fabricated state).
  Restore `.badge.new` only once real unlock timestamps exist.
- **NavRail keyboard-hint desync (bites in Phase E).** `NavRail` numbers hints from the *filtered*
  screen list; `App` binds `1`–`5` to the *unfiltered* `SCREENS`. Dormant today (`enabled` isn't
  passed). The moment feature toggles hide a middle screen, the shown hint and the shortcut disagree.
  Decide: stable per-screen hints, or index the filtered list in both places.
- **`key={active}` remounts screens** on every nav → Board refetches each time. Spec-mandated; revisit
  if it bites.
- **Board assembly has no caching** — re-walks and re-parses every `.md` on each `GET /api/board`.
  The mtime cache pattern already exists in `server/cache.js`; reuse it if this gets slow.

**Minor / cosmetic**
- Unused catch bindings in `server/board/sources.js`.
- `deepMerge` (`server/state/config.js`) lacks an `!Array.isArray(base[k])` guard (latent only).
- `parseDueDate` has no calendar-range validation ("Aug 45" → "2026-08-45"); `autoColumn`'s NaN guard
  makes it inert.
- Flat (non-hierarchical) heading-severity tracking in `pendingItems.js`.
- `Board.test.jsx` motion-off test is a render smoke test — it wouldn't catch a regression.

## Roadmap after Phase B

C: Projects · D: Skills · E: Settings (wires the existing `/api/config` toggles) ·
F: agent-adapter layer + `/api/agents` (makes plug-and-play real) · G: open-source prep + DMG.
Details in the Atlas redesign spec.

## Ground rules that must not regress

- **Read-only** over `~/.claude` and all project repos. Only ever write to `~/.claude-dashboard/`.
- Privacy: derive from structure only — never parse or display conversation text.
- Plain JS/JSX. Style only through Atlas tokens; never hardcode a hex in a component.
- Every phase is TDD and is not "done" until verified live in the browser.
