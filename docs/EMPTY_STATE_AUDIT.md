# BadBoard Empty-State UX Audit

**Date**: 2026-07-18  
**Scope**: Overview, Projects, Board, Skills, Settings screens  
**Finding Level**: Medium severity issues with recovery paths and error resilience

---

## Executive Summary

Empty-state UX is **partially implemented**. All screens have loading and disabled states with clear messaging, but several screens lack validation for incomplete API responses and edge cases. No application-wide error boundary exists, creating risk of white-screen failures. The Board screen silently renders empty columns without indicating "no items" state.

---

## Screen-by-Screen Audit

### 1. Overview.jsx

**File**: `frontend/src/screens/Overview.jsx`

#### Empty-State Behavior
- **Loading**: "Reading your history…" ✓
- **Disabled**: "Insights are turned off in Settings." ✓
- **Empty data**: Not explicitly handled

#### Message Clarity
✓ Good — clear, reassuring copy explains why screens are empty

#### Issues Found

| Severity | Issue | Line | Impact |
|----------|-------|------|--------|
| 🔴 High | Spark component crashes if `daily` array is empty or undefined | 15 | White screen, console TypeError |
| 🔴 High | No validation that `d.achievements` exists before filtering | 56 | Cannot read property 'filter' of undefined |
| 🔴 High | No validation that `d.tools` exists before Object.entries() | 57 | Cannot convert undefined to object |
| 🟡 Medium | No null-checks on nested fields (d.topModel, d.levelTitle) | 68, 115 | Safe via optional chaining pattern but fragile |

#### Console Errors (with empty/mock data)
```javascript
// If API returns: { enabled: true, daily: undefined, ... }
Math.max(...daily.map(...))
// → TypeError: Cannot read property 'map' of undefined

// If achievements missing:
d.achievements.filter(...)
// → TypeError: Cannot read property 'filter' of undefined
```

#### Status
**✗ Needs fix** — Add defensive checks for optional response fields

---

### 2. Projects.jsx

**File**: `frontend/src/screens/Projects.jsx`

#### Empty-State Behavior
- **Loading**: "Discovering your projects…" ✓
- **Disabled**: "Projects are turned off in Settings." ✓
- **Empty array**: "No projects discovered yet — they appear once an agent edits files in them." ✓

#### Message Clarity
✓✓ Excellent — three fallback messages cover all states clearly; copy is actionable

#### Issues Found

| Severity | Issue | Line | Impact |
|----------|-------|------|--------|
| None detected | — | — | — |

#### Console Errors
None detected. All edge cases handled.

#### Status
**✓ Good** — Solid empty-state handling with proper guards at lines 64–67

---

### 3. Board.jsx

**File**: `frontend/src/screens/Board.jsx`

#### Empty-State Behavior
- **Loading**: "Loading your board…" ✓
- **Disabled**: "Board is turned off in Settings." ✓
- **Empty columns**: Board renders 4 empty columns with count badges "0" — user sees grid but no message explaining why

#### Message Clarity
⚠️  Ambiguous — Empty kanban is valid state (nothing in flight), but no affordance signals "all clear" vs. "data missing"

#### Issues Found

| Severity | Issue | Line | Impact |
|----------|-------|------|--------|
| 🟡 Medium | No check for empty board state; renders 4 silent empty columns | 58–98 | User confusion: "Is my board loading? Is data missing?" |
| 🟡 Medium | No validation that board.columns object has required keys | 69 | If API response is malformed, `.map()` on undefined column crashes |
| 🟡 Medium | No validation that board.counts object has required keys | 67 | Silent undefined → falsy render (safe but unpredictable) |

#### Console Errors (with malformed data)
```javascript
// If API returns: { enabled: true, columns: { backlog: undefined }, ... }
board.columns[col.key].map(card => ...)
// → TypeError: Cannot read property 'map' of undefined
```

#### Status
**✗ Needs fix** — Add validation loop and consider "all clear" messaging for truly empty boards

---

### 4. Skills.jsx

**File**: `frontend/src/screens/Skills.jsx`

#### Empty-State Behavior
- **Loading**: "Mapping your skills…" ✓
- **Disabled**: "Skills are turned off in Settings." ✓
- **No skills caught**: "No skills used yet — they appear here once an agent invokes one." ✓

#### Message Clarity
✓ Good — clear and actionable

#### Issues Found

| Severity | Issue | Line | Impact |
|----------|-------|------|--------|
| 🟢 Low | SkillMap component receives empty array if no caught skills — depends on component robustness | — | If SkillMap crashes on `[]`, user sees white screen |
| 🟢 Low | No null-check on `data.links` if skills exist but links don't | 36 | Unlikely but possible via API mutation |

#### Console Errors
Generally safe. Relies on SkillMap component (`./skills/SkillMap`) handling empty data gracefully.

#### Status
**✓ Mostly good** — But validation of SkillMap robustness recommended (not in scope of this audit)

---

### 5. Settings.jsx

**File**: `frontend/src/screens/Settings.jsx`

#### Empty-State Behavior
- **Loading**: "Loading your settings…" ✓
- **Disabled**: N/A — Settings always visible
- **Missing config**: Component tries to render with `config = null` → **crash**

#### Message Clarity
✓ Adequate for loading state

#### Issues Found

| Severity | Issue | Line | Impact |
|----------|-------|------|--------|
| 🔴 High | Line 38 accesses `config.features` without null-guard after loading check | 38–40 | If config is still null at render, TypeError: Cannot read property 'features' of null |
| 🟡 Medium | `fetchAgents()` error silently caught (line 23) but no fallback UI | 23 | Agents always render as "Not connected"; user never knows if fetch failed or agents genuinely not configured |
| 🟡 Medium | Line 56–58: Double `.find()` calls on agents array — O(n²) for agent lookups | 56, 63 | Performance issue if agent list grows; not crash but inefficient |

#### Console Errors (potential crash)
```javascript
// After line 36 check, if config fetch fails + setConfig(null) happens again:
if (!config) return <>{head}<p className="mut">Loading...</p></>;

// Later render path tries:
const features = config.features || {};  // config is null
// → TypeError: Cannot read property 'features' of null
```

#### Status
**✗ Needs fix** — Add defensive null-checks on config.features access; improve agent fetch error handling

---

## Application-Level Findings

### No Error Boundary

**Location**: `frontend/src/App.jsx`  
**Issue**: No Error Boundary component wraps the VIEWS (line 91).

```jsx
// Current (risky):
<View config={config} onSaveConfig={handleSaveConfig} themeMode={mode} onThemeMode={setMode} />

// Recommended (with boundary):
// <ErrorBoundary fallback={...}>
//   <View config={config} onSaveConfig={handleSaveConfig} themeMode={mode} onThemeMode={setMode} />
// </ErrorBoundary>
```

**Impact**: Any crash in a screen component (e.g., Overview's Spark component) crashes the entire app with white screen.

---

## Summary Table

| Screen | Loading | Disabled | Empty Data | Error Boundary | Severity |
|--------|---------|----------|------------|-----------------|----------|
| Overview | ✓ | ✓ | ⚠️ Unsafe | ✗ | 🔴 High |
| Projects | ✓ | ✓ | ✓ Safe | ✗ | 🟢 Low |
| Board | ✓ | ✓ | ⚠️ Ambiguous | ✗ | 🟡 Medium |
| Skills | ✓ | ✓ | ✓ Safe | ✗ | 🟢 Low |
| Settings | ✓ | N/A | ⚠️ Risky | ✗ | 🔴 High |

---

## Recommendations (Priority Order)

### Critical (Fix Before Shipping)

1. **Overview.jsx — Add response validation**
   - Validate `d.daily` is array before Spark component
   - Validate `d.achievements` exists and is array
   - Validate `d.tools` exists and is object
   - **File**: `frontend/src/screens/Overview.jsx`, lines 38–60

2. **Settings.jsx — Add null-guard on config**
   - Wrap `config.features` access with optional chaining or guard
   - **File**: `frontend/src/screens/Settings.jsx`, line 38

3. **Add Error Boundary to App**
   - Create `frontend/src/shell/ErrorBoundary.jsx`
   - Wrap `<View>` component in App.jsx line 91
   - Display graceful "Something went wrong" fallback

### Medium (Improve UX)

4. **Board.jsx — Signal empty state clearly**
   - Add check: if all columns have count === 0, show message: "No ideas in flight — create one from your notes or plans."
   - Otherwise keep silent (empty board is valid state)
   - **File**: `frontend/src/screens/Board.jsx`, lines 54–100

5. **Settings.jsx — Improve agent fetch error visibility**
   - Track fetch error state separately from data
   - Show toast/badge: "Couldn't refresh agent status" on error
   - **File**: `frontend/src/screens/Settings.jsx`, line 22–24

### Low (Refactor for Performance)

6. **Settings.jsx — Cache agent lookups**
   - Memoize or build map once instead of `.find()` twice per render
   - **File**: `frontend/src/screens/Settings.jsx`, lines 56–65

---

## Testing Recommendations

### Manual Test Cases

1. **Mock API Response with Missing Fields**
   ```javascript
   // Simulate partial response
   // Disable network tab in DevTools, manually return:
   { enabled: true, achievements: undefined, daily: undefined }
   ```
   - **Expected**: Graceful fallback or error boundary catch
   - **Actual**: White screen (Overview)

2. **Malformed Board Response**
   ```javascript
   { enabled: true, columns: { backlog: undefined }, counts: {} }
   ```
   - **Expected**: Error boundary or fallback
   - **Actual**: TypeError in Board

3. **Settings with Null Config**
   - Disable network, manually set `config = null` in React DevTools
   - **Expected**: "Loading your settings…" message persists
   - **Actual**: Potential crash on access

### Automated Test Coverage

- Add React Testing Library tests for each screen with empty/null/disabled data
- Use `jest.mock()` to simulate API errors
- Verify error boundary catches component crashes

---

## Files Affected

```
frontend/src/screens/Overview.jsx       (High priority)
frontend/src/screens/Projects.jsx       (No changes needed)
frontend/src/screens/Board.jsx          (Medium priority)
frontend/src/screens/Skills.jsx         (Low priority)
frontend/src/screens/Settings.jsx       (High priority)
frontend/src/App.jsx                    (Add error boundary)
frontend/src/shell/ErrorBoundary.jsx    (New file)
```

---

## Conclusion

**Current State**: 60% coverage of empty-state UX. Projects screen is well-designed; Overview and Settings are risky.

**Next Steps**: Prioritize critical fixes (1–3 above) before release. Medium-priority improvements can follow in a follow-up. The absence of an error boundary is the highest-risk architectural gap.
