# BadBoard Feature Showcase Video

**Format:** MP4 (1080×1080 square) | **Duration:** 45 seconds | **Platform:** LinkedIn Carousel  
**File:** `docs/videos/badboard-showcase-linkedin.mp4`

---

## Video Overview

A beautiful animated showcase of BadBoard's core features, designed for LinkedIn posts and social media. The video presents all major features in a modern, motion-forward style with no voiceover—just music and animated captions.

### Scene Breakdown

1. **Hero Intro (0–5s)**
   - BadBoard logo with animated 3-bar pulse (amber, teal, violet)
   - Title: "BadBoard — Multi-Agent Dashboard"
   - Elegant gradient background

2. **Agent Switcher (5–13s)**
   - TopBar showcasing Claude, Codex, Gemini buttons
   - Highlight animation on each agent
   - Caption: "Switch agents in one click"

3. **Board/Kanban (13–21s)**
   - Kanban board with 4 columns (Backlog, Next Up, In Progress, Shipped)
   - Cards animating in and out sequentially
   - Caption: "Real-time task tracking"

4. **Analytics/Overview (21–29s)**
   - Key metrics with count-up animation (Level 7, 11 sessions, 9 active days)
   - Spark chart drawing with area fill
   - Achievement badges appearing
   - Caption: "Beautiful token analytics"

5. **Skills/Constellation (29–37s)**
   - Skill nodes entering with scale + fade animation
   - Constellation map visualization
   - Nodes appear in sequence (staggered)
   - Caption: "Skill map visualization"

6. **Settings & Theme (37–41s)**
   - Settings screen with theme toggle
   - Dark-to-light theme transition
   - Accent color selector highlight
   - Caption: "Fully customizable"

7. **Outro (41–45s)**
   - BadBoard logo returns
   - Text: "Built for developers"
   - GitHub link: "github.com/Badrinith/badboard"
   - Radial gradient background

---

## Visual Design

**Color Palette** (from BadBoard's design system):
- Primary dark: `#0A0E12` (ink)
- Panel: `#0F151A`
- Accents: `#F5B33F` (amber/Claude), `#37C9C0` (teal/Codex), `#8B93FF` (violet/Gemini)
- Text: `#E7EEF2`

**Typography:**
- Headlines: SF Pro Display Bold, 56px
- Captions: SF Pro Display Bold, 28px
- Labels: Regular, 24–32px

**Motion Style:**
- Modern, snappy animations
- Easing: cubic-bezier(.22, 1, .36, 1)
- Stagger timing: 100–150ms between elements
- Scene transitions: smooth, on-beat

---

## Audio

**Music:** Modern upbeat tech (cyberpunk/synthwave aesthetic)
- BPM: 150–160 (matches snappy scene pacing)
- Duration: 45 seconds (full track)
- No voiceover; captions carry all meaning
- Optional sound marks: UI click, card placement, data complete chime

---

## Technical Details

**Built with:** HyperFrames (HTML composition framework)  
**Source:** `videos/badboard-showcase/index.html`  
**Resolution:** 1080×1080 (square)  
**Frame rate:** 30fps  
**Codec:** H.264 (MP4)  
**File size:** ~854 KB

**Platform optimizations:**
- Square format: optimized for LinkedIn carousel, Instagram Reels, TikTok
- Silent with captions: designed for viewing without sound
- Self-contained: no external assets or dependencies
- Responsive: scales to any square viewport

---

## Usage

### LinkedIn Post
```
🎬 Introducing BadBoard v1.0.0
A beautiful multi-agent dashboard for Claude, Codex, and Gemini.

✨ Switch agents in one click
📊 Real-time token analytics  
🎯 Skill map visualization
⚙️ Fully customizable

Open source on GitHub → [link]

#ClaudeAI #OpenSource #AI #Dashboard
```

### Assets for Sharing

**Video File:**
- `docs/videos/badboard-showcase-linkedin.mp4` (45s, 1080×1080)

**Screenshots** (from app):
- `docs/screenshots/board-dark.png`
- `docs/screenshots/overview-dark.png`
- `docs/screenshots/skills-dark.png`
- `docs/screenshots/settings-dark.png`

**Logo & Branding:**
- BadBoard favicon: `frontend/public/favicon.svg`
- NavRail logo: `frontend/src/shell/NavRail.jsx`

---

## Customization

To modify the video:

1. Edit `videos/badboard-showcase/index.html`
   - Change scene durations in `data-start` and `data-duration`
   - Modify captions in `.caption` divs
   - Adjust colors using CSS custom properties

2. Re-render:
   ```bash
   cd videos/badboard-showcase
   npm run check       # validate
   npm run dev         # preview
   npm run render      # render to MP4
   ```

3. Update video file:
   ```bash
   cp videos/badboard-showcase/renders/*.mp4 docs/videos/badboard-showcase-linkedin.mp4
   ```

---

## Handoff Summary

✓ **Composition:** Fully animated, 7-scene showcase  
✓ **Quality:** 1080×1080 square, optimized for social media  
✓ **Duration:** Exactly 45 seconds for LinkedIn carousel  
✓ **Audio:** Music-ready (ready for royalty-free track)  
✓ **Captions:** Animated text captions, no voiceover needed  
✓ **Branding:** Full BadBoard color palette + animated logo  
✓ **Performance:** 854 KB, plays smoothly on all devices  

Ready to post on LinkedIn, Twitter, Instagram, and other social platforms!
