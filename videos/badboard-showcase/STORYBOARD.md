# BadBoard Showcase Storyboard

**Duration:** 45 seconds | **Aspect:** 1080×1080 (square) | **Format:** LinkedIn carousel

---

## Frame 1 – Hero Intro (0–5s)
**Status:** outline  
**Motion:** Entrance + logo animation  
**Copy:** "BadBoard — Multi-Agent Dashboard"

- Dark background (--ink: #0A0E12)
- BadBoard 3-bar logo animates from center (staggered pulse: amber, teal, violet)
- Title text fades in below logo
- Motion: `entrance-pulse` (slow zoom + stagger)

---

## Frame 2 – Agent Switcher (5–13s)
**Status:** outline  
**Motion:** Agent cycle + highlight  
**Copy:** "Switch agents in one click"

- TopBar showing Claude selected
- Click/tap animation highlighting Claude button
- Smooth transition to Codex (green highlight)
- Transition to Gemini (violet highlight)
- Back to Claude
- Motion: `highlight-pulse` (glow effect on each agent)

---

## Frame 3 – Board/Kanban (13–21s)
**Status:** outline  
**Motion:** Card cascade + column fade  
**Copy:** "Real-time task tracking"

- Board screen with 4 columns (Backlog, Next Up, In Progress, Shipped)
- Cards animate in sequentially across columns
- Cards animate out (task complete flow)
- Column headers highlight in sequence
- Motion: `cascade-in` (staggered arrival), `card-slide-out` (completion)

---

## Frame 4 – Overview/Analytics (21–29s)
**Status:** outline  
**Motion:** Stat count-up + chart draw  
**Copy:** "Beautiful token analytics"

- Overview screen fades in
- Key metrics count up: Level 7, 11 sessions, 9 active days
- Spark chart animates (area fill + line draw)
- Achievement badges appear
- Motion: `count-up` (number animation), `chart-draw` (path animation)

---

## Frame 5 – Skills/Constellation (29–37s)
**Status:** outline  
**Motion:** Node entrance + glow  
**Copy:** "Skill map visualization"

- Skills constellation map appears
- Nodes animate in with staggered entrance
- Lines connect between nodes
- Top skills list fades in on the right
- Motion: `node-entrance` (scale + fade), `line-draw` (SVG stroke)

---

## Frame 6 – Settings & Theme (37–41s)
**Status:** outline  
**Motion:** Toggle + switch transition  
**Copy:** "Fully customizable"

- Settings screen shows agent switcher
- Theme toggle switches from dark to light (transition)
- Screen flickers to light theme
- Accent color selector highlights
- Motion: `theme-transition` (cross-fade), `toggle-flip`

---

## Frame 7 – Outro (41–45s)
**Status:** outline  
**Motion:** Convergence + text entrance  
**Copy:** "Built for developers" + "Open source on GitHub"

- All screens (Board, Overview, Skills) converge to center
- BadBoard logo returns center stage
- Text: "Built for developers"
- Text: "github.com/Badrinith/badboard"
- Motion: `convergence` (all elements scale to center), `text-fade`

---

## Audio Plan

**Music:** Modern upbeat tech (cyberpunk/synthwave)
- BPM: 150–160 (snappy feel)
- Duration: 45s (full track)
- Beats align with major scene transitions
- No voiceover; captions carry meaning

**Sound Marks (optional):**
- Subtle UI click on agent switch
- Card placement sound on Kanban
- Data complete chime on analytics

---

## Design System

**Colors (from atlas.css):**
- --ink: #0A0E12 (dark background)
- --panel: #0F151A (panel backgrounds)
- --amber: #F5B33F (Claude accent)
- --teal: #37C9C0 (Codex accent)
- --violet: #8B93FF (Gemini accent)
- --text: #E7EEF2 (primary text)

**Typography:**
- Font: SF Pro Display (system-ui fallback)
- Headlines: Bold, 48–64px
- Captions: Regular, 24–32px
- Tracking: Tight, modern minimalist

**Motion Defaults:**
- Easing: cubic-bezier(.22, 1, .36, 1) (--e variable)
- Stagger offset: 100–150ms between items
- Duration: 400–800ms per animation
- Transitions: 300ms smooth fade/slide

---

## Implementation Notes

- Use real BadBoard app screenshots where possible
- Logo 3-bar animation: scale Y (0.6 to 1.0) + opacity pulse
- Each scene: static hero state first, motion second
- Cuts on beat: align scene transitions to music tempo
- 45s = ~180 frames at 24fps or ~270 frames at 30fps
- Optimize for square viewport: center focal elements, avoid extremes

---

## Review Checklist

- [ ] Hero logo animation feels modern + snappy
- [ ] Agent switcher clearly shows multi-agent capability
- [ ] Board cards flow naturally (Kanban aesthetic)
- [ ] Analytics numbers count up (satisfying visual)
- [ ] Skills constellation is recognizable from app
- [ ] Theme transition shows customization
- [ ] Outro clearly calls action (GitHub)
- [ ] Music tempo matches scene pacing
- [ ] Text captions readable at 1080×1080
- [ ] Total duration exactly 45s
- [ ] No jarring cuts; smooth transitions throughout

