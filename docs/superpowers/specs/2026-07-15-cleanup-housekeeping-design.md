# Cleanup & Housekeeping — Design

## Purpose

Sub-project 1 of 5 in the Claude Dashboard roadmap (cleanup → generify/package →
expanded analytics → projects page → context window/vector map). Small,
low-risk pass to tidy the repo before the larger feature work begins.

## Scope

- Add `.DS_Store` to `.gitignore`; remove the three existing `.DS_Store` files
  (`.DS_Store`, `docs/.DS_Store`, `docs/superpowers/.DS_Store`) from disk/git.
- Delete unused Vite scaffolding: `frontend/src/assets/react.svg`,
  `frontend/src/assets/hero.png`, `frontend/src/App.css` — confirmed via grep
  that none are imported anywhere in `frontend/src`.
- Commit `.claude/launch.json` (added in a prior session so the browser
  preview tool can launch the dev server by name) — it's useful project
  config, not a personal/local-only file.

## Out of scope

- No code behavior changes, no dependency changes, no test changes.
- No changes to `server/` or existing screen components.

## Testing

- `npx jest` and `cd frontend && npx vitest run` still pass (no code touched,
  so this just confirms nothing broke).
- `git status` clean after commit — no stray untracked files left.
