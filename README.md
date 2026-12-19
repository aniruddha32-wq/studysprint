# StudySprint — Smart Study Planner

A client-side, no-login study tracking application built with vanilla HTML5, CSS3, and ES Modules. Track study sessions, monitor progress with beautiful dashboards, and export your data — all running entirely in your browser.

---

## Project Overview

StudySprint is a lightweight study planner designed for students and self-learners who want a private, offline-first tool to log study sessions, monitor weekly goals, track streaks, and visualize progress. No accounts, no cloud, no tracking — just your data in your browser.

**Core Philosophy**: Free-first, privacy-first, offline-first. All data lives in your browser's localStorage. Export anytime via JSON or CSV.

---

## Features

### Mandatory Features (F1–F6)

| Feature | Description |
|---------|-------------|
| **F1 — Validation & Conditional Form** | Real calendar date validation (rejects Feb 30, Sep 31, etc.), minutes 1–1440, required fields, future-date prevention, custom subject input, conditional custom field visibility. Preserves user input on validation failure. |
| **F2 — Newest-First Persistent History** | Sessions display newest-first (by date desc, then timestamp desc). Full localStorage persistence with versioned keys. Survives reload, browser close, and works offline. |
| **F3 — Fully Reactive CRUD** | Add, edit, delete sessions. All dashboard KPIs, charts, alerts, streak, XP, and Weakest Subject recalculate immediately after any change. |
| **F4 — Combined Filters & Search** | Subject filter, start-date filter, end-date filter, search box (subject + topic/notes). All filters work together. Clear Filters button restores full history. Empty state shown when no results. |
| **F5 — Complete Dashboard** | • Rolling 7-day study hours/minutes<br>• Weekly goal progress bar + circular progress<br>• Subject statistics chart (Bar/Doughnut toggle, 7/30-day period toggle)<br>• Weakest Subject (lowest avg confidence, min 2 sessions, tie-break by fewest minutes)<br>• XP & Level system (10 XP/min, 1000 XP/level)<br>• Streak & Best Streak tracking |
| **F6 — Dynamic Smart Alerts** | 1. **Weekly Shortfall**: shows remaining hours vs goal<br>2. **Weak Subject**: avg confidence < 3 with ≥2 sessions<br>3. **3+ Day Inactive**: subject not studied in 3+ calendar days<br>4. **Slacking**: 48+ hours since any session<br>All alerts update dynamically on CRUD, disappear when resolved, use severity styling (info/warning/danger). |

### Bonus Features (Implemented)

| Feature | Description |
|---------|-------------|
| **Exam Countdown** | Add/edit/delete exams with name, date, description. Shows days remaining, "Today!", or "Passed" states. |
| **Focus Timer** | Pomodoro presets (25m, 45m, 15m, custom). Logs session automatically on completion with XP (deduplicated via ledger). |
| **Study Streak** | Consecutive-day streak with Best Streak persistence. |
| **XP & Levels** | 10 XP per minute, 1000 XP per level. Titles: Novice → Scholar → Expert → Grandmaster. **XP ledger prevents duplication on edit/reload/timer complete.** |
| **Toast Notifications** | Viewport-aware toasts (max-width 90vw, mobile-safe positioning via CSS). |
| **Rule-Based Study Coach** | Data-driven recommendations (weakest subject, inactive Science, goal shortfall, streak at risk, low confidence, goal completed, exam approaching). Deterministic, no external AI. |
| **Quick Revision Queue** | Add revision topics with subject, due date, priority (high/medium/low), mark complete, delete. Persists in localStorage. Shows overdue/upcoming. |
| **JSON Export** | Full backup: sessions, exams, revision queue, goal, streak, XP ledger, schema version, export timestamp. |
| **CSV Export** | Study history: Date, Subject, Minutes, Confidence, Notes. Correct CSV escaping (quotes, commas, newlines). |
| **JSON Import** | Full backup restore with schema validation (version, timestamp, required arrays). Confirm modal prevents accidental overwrite. Re-renders all views and toasts on success. |
| **Keyboard Shortcuts** | `/` — focus Search; `n` — open New Session modal; `Escape` — close any open modal or cancel focused input. Context-aware (ignores shortcuts while typing in inputs). |
| **PWA Manifest** | `manifest.json` with theme color `#101713`, standalone display, SVG icon. Installable on supported browsers. |
| **Offline-Safe Chart Fallback** | If Chart.js CDN fails (offline), renders styled text-based subject breakdown with percentage bars — no broken UI. |
| **Demo Data & Reset** | First-load sample data with init marker. **Clear All** wipes everything. **Reset Demo Data** clears and reloads demo. Both confirm before action. Init marker prevents demo reinsertion after deliberate clear. |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Structure | HTML5 (semantic, accessible) |
| Styling | CSS3 (Custom Properties, Grid, Flexbox, Mobile-first) |
| Logic | Vanilla ES Modules (`type="module"` in index.html) |
| Charts | Chart.js v4 (loaded via CDN) |
| Persistence | localStorage only (versioned keys, safe JSON parse/stringify) |
| Icons | Inline SVG (zero 404s, including favicon) |
| Build/Deps | None — zero build step, zero npm dependencies required |

---

## Installation & Development

```bash
# Clone
git clone <repository-url>
cd study-sprint

# Serve locally (Python 3)
python3 -m http.server 8000

# Or with Node (if available)
npx serve -s .

# Open in browser
# http://localhost:8000
```

No `npm install`, no build step, no environment variables required.

---

## Data & Privacy

- **No-login access**: Open the page and start immediately.
- **Client-side architecture**: All logic runs in your browser. No server, no backend, no API calls.
- **localStorage persistence**: Data survives browser restarts. Versioned keys (`_v1`) enable future migrations.
- **JSON Backup**: One-click export of all data + schema version + timestamp.
- **CSV Export**: Study history with proper escaping for spreadsheet compatibility.
- **No required backend**: Fully functional offline.
- **No API keys, secrets, or credentials**: None exist in the codebase.
- **No tracking**: No analytics, no third-party scripts beyond Chart.js CDN.

---

## Screenshots

| Screenshot | Location |
|------------|----------|
| Main Dashboard (Desktop) | `screenshots/desktop.png` |
| Mobile Layout | `screenshots/mobile.png` |

> Screenshots are committed to the repository. Open them directly in the file tree or via raw GitHub URLs.

---

## Future Version 2 (Planned Roadmap)

The following features are **planned** and **not yet implemented**:

- [ ] **PWA Service Worker** — Background sync, full offline support, cache-first strategy
- [ ] **Android APK** — Capacitor/Cordova wrapper for Play Store distribution
- [ ] **Windows EXE** — Electron/Tauri desktop build for Microsoft Store
- [ ] **Linux DEB** — Packaged .deb for apt-based distributions
- [ ] **Improved Offline Support** — IndexedDB for larger datasets, background sync
- [ ] **Optional Synchronization** — Opt-in, user-controlled sync (WebRTC, Firebase, or self-hosted). **Never mandatory.**
- [ ] **Non-Paywalled, Free-First Tiering** — Core features remain free forever. Any future premium tier only adds convenience (cloud sync, advanced analytics), never gates core functionality.

**Currently Implemented**: All mandatory features (F1–F6), all bonus features, plus JSON Import, Keyboard Shortcuts, PWA Manifest, and Offline-Safe Chart Fallback.

---

## License

MIT — Free for personal and commercial use.