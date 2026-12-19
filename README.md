# StudySprint ⚡ — Smart Study Planner

> **IAIB 2026 Hackathon Project (Problem Statement 03)**  
> A gaming-HUD-inspired smart study tracker built with vanilla HTML5, CSS3, and modern ES modules. Zero frameworks, zero external build tools, fully responsive from 360px mobile to 4K desktop.

---

## 🎮 Features Checklist (Mandatory F1–F6)

- [x] **F1: Form Validation & Entry**
  - Date input defaults to today, rejects future dates with a clear error badge.
  - Minutes input strictly validated (integer $\ge 1$, max 1440).
  - 1–5 gaming confidence rating with accessible radio buttons.
  - Custom subject dropdown support for arbitrary topics.
- [x] **F2: Session Persistence & Dynamic History**
  - Fully synced to browser `localStorage`.
  - Always sorted newest-first by session date and creation timestamp.
  - Inline SVG favicon prevents 404 console errors.
- [x] **F3: CRUD (Inline Edit & Accessible Delete Modal)**
  - Edit loads existing session into the form and updates state badge to "Edit Entry".
  - Cancel button exits edit mode smoothly.
  - Delete features a custom accessible `<dialog>` confirmation modal.
- [x] **F4: Multi-Filter Search Bar**
  - Real-time search across subject and topic strings.
  - Subject dropdown filter populated dynamically from unique logged subjects.
  - Date range filters (`from` and `to`).
  - Active session counter: *"Showing X of Y sessions"*.
- [x] **F5: Dynamic Dashboard & Analytics**
  - Weekly study goal progress bar with live hour tracking and percentage.
  - Consecutive day study streak counter with daily status indicator.
  - Gamified XP progression system (levels up every 300 minutes / 600 XP).
  - Subject study time breakdown using Chart.js v4 (switchable between Bar and Doughnut charts, toggleable between Last 7 Days and All Time).
- [x] **F6: Smart Alerts & Study Health Checks**
  - ⚠️ **Weekly Shortfall**: Flags remaining hours needed to hit weekly goal.
  - ⚠️ **Neglected Subjects**: Flags any subject not studied in 3+ days.
  - ⚠️ **Slacking Warning**: Displays an alert if no study logged in over 48 hours.
  - ⚠️ **Confidence Alert**: Highlights subjects where average confidence is $\le 2$ (struggling).

---

## 🚀 Bonus Features

1. **Focus Timer (Pomodoro HUD)**: Integrated 15m, 25m, 45m, and custom presets with direct "Log Session" handoff into the study tracker.
2. **Exam Countdown**: Add target exams with date pickers and real-time remaining day calculation.
3. **Smart Study Coach**: Heuristic AI-like engine that analyzes study habits, alerts, and subject distribution to generate actionable daily sprint recommendations.
4. **Judge Sample Data Loader**: One-click "Load Sample Data" button in the HUD header to pre-populate 7 realistic sessions across 6 days and 2 upcoming exams for instant evaluation in Incognito mode.

---

## 💻 Local Run Instructions

No `npm install` or compilation step required. StudySprint runs directly in any modern browser:

```bash
# Clone the repository
git clone https://github.com/your-username/studysprint.git
cd studysprint

# Serve locally using Python
python3 -m http.server 8000

# Open in browser
xdg-open http://localhost:8000
```

Or simply open `index.html` directly in your web browser.

---

## 📱 Mobile Responsiveness

- Tested and verified at **360x740** viewport (standard budget Android / iPhone SE).
- Zero horizontal overflow (`document.body.scrollWidth === window.innerWidth`).
- Flex/grid wrapping applied to all action toolbars and confidence scales.
