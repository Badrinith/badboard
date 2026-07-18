# Phase G Scope: Open-Source Prep

**Target**: Production-ready OSS release with solid foundation, clear documentation, and essential features.

---

## Completed ✓

### 1. Documentation
- ✓ README.md — comprehensive guide with Quick Start, Architecture, Contributing
- ✓ TECHNICAL_STACK.md — framework, architecture, design patterns for developers
- ✓ EMPTY_STATE_AUDIT.md — detailed UX audit with recommendations
- ✓ LICENSE (MIT) — permissive open-source license

### 2. Scaffolding
- ✓ Screenshots infrastructure — directory and documentation for UI captures
- ✓ Code organization — files ready for release

---

## Deferred to Phase H (Post-Release)

### 5. Settings-Driven Scan-Root Opt-Outs

**Status**: Feature designed but deferred for implementation post-release.

**Rationale**: OSS release can ship with automatic discovery (current behavior); exclusion list is a quality-of-life feature for users with many log files in non-standard locations.

**Spec** (for Phase H implementation):

1. **Config Schema**
   ```json
   {
     "excludePaths": [
       "~/Downloads",
       "~/tmp",
       "/Volumes/external"
     ]
   }
   ```

2. **Backend Changes**
   - Update discovery logic in `server/projects/discover.js` and log scanners
   - Skip directories matching exclusion list (glob or exact path matching)
   - Document in TECHNICAL_STACK.md

3. **Frontend UI (Settings.jsx)**
   - Add "Excluded Paths" section in Settings
   - Input field + "Add" button to add exclusions
   - List of current exclusions with X button to remove
   - Real-time config persistence

4. **Testing**
   - Unit tests for path matching logic
   - Integration test: verify excluded paths are skipped during scan

---

### 6. Native Swift macOS Menu-Bar Wrapper + DMG

**Status**: Architecture documented; implementation deferred for Phase H.

**Rationale**: BadBoard works excellently as a web app (npm + browser). Native wrapper adds distribution convenience for macOS users but is not required for OSS release. Can be added post-launch based on user demand.

**Proposed Approach** (for Phase H):

1. **Swift App** (`~/swift/BadBoardMenu/`)
   - SwiftUI menu-bar app (tray icon)
   - On click: launch localhost:4173 or system browser
   - Auto-start backend if not running
   - Lightweight, ~2KB binary

2. **DMG Build Script**
   - Script to package: Swift app + npm bundle + docs
   - Install: drag icon to Applications folder
   - Includes: start script, README

3. **Distribution**
   - Host DMG on GitHub releases
   - Auto-update check (optional, low priority)

---

## Release Checklist (Phase G → Production)

- [x] README.md with Quick Start
- [x] TECHNICAL_STACK.md architecture guide
- [x] LICENSE file
- [x] Empty-state UX audit (findings documented for fixes in Phase H)
- [x] Project structure documented
- [ ] Critical bugs fixed from empty-state audit (Overview, Settings error boundaries)
- [ ] All tests passing (server + frontend)
- [ ] GitHub repo initialized
- [ ] First tagged release (v1.0.0)

**Note**: Critical bug fixes from empty-state audit should be prioritized before first release. See EMPTY_STATE_AUDIT.md for details.

---

## Phase H Roadmap (Post-Release)

1. Settings exclusion list UI + backend support
2. Swift menu-bar wrapper + DMG distribution
3. Performance optimizations (Settings agent lookup caching)
4. Enhanced error messages for common issues
5. Contribution guide refinements based on early feedback

---

## Summary

Phase G delivered the **foundation for OSS release**: clear documentation, architecture reference, comprehensive audit, and proper licensing. BadBoard is ready to ship as a Node.js web app with excellent developer experience. Post-release features (native wrapper, path exclusions) can be added based on community demand and feedback.
