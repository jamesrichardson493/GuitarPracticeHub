# Guitar Practice Hub

A unified studio command center bringing together all four guitar practice apps — **432 standalone mastery lessons (across 108 modules)** — with embedded same-origin launching, cross-app progress tracking, a Daily Practice Stack runner, and idempotent **Smart-Merge JSON backup/restore**.

## Included Studios

| Studio | Discipline | Lessons | Live App |
| --- | --- | --- | --- |
| **ThumbForge** | Thumb Independence | 120 lessons (30 modules) | https://jamesrichardson493.github.io/ThumbForge/ |
| **FunkPocket** | Rhythm Development | 120 lessons (30 modules) | https://jamesrichardson493.github.io/FunkPocket/ |
| **FlatpickForge** | Flatpicking | 96 lessons (24 modules) | https://jamesrichardson493.github.io/FlatpickForge/ |
| **PentatonicTarget** | Pentatonic Practice | 96 lessons (24 modules) | https://jamesrichardson493.github.io/PentatonicTarget/ |

## Features

- **Unified Telemetry & Streak:** Reads all four studios' `localStorage` keys on the same origin (`jamesrichardson493.github.io` live, or `/apps/<slug>/` locally via Vite middleware) to compute combined time, sessions, suite mastery (`X / 432`), and daily streak.
- **Smart Pareto Next Session:** Recommends whichever studio maximizes balanced progress right now.
- **Embedded Studio Switcher:** Launch any studio inside the full-screen hub workspace with quick top-bar switching, reload, and new-tab opening.
- **Daily Practice Stack:** Build and run ordered 10-minute blocks with presets (`20-Min Quick Hit`, `30-Min Balanced`, `40-Min Full Suite`) and automatic same-day completion detection.
- **Unified Activity & Smart-Merge Backup:** View combined session history, discipline balance bars, and export/import a single JSON backup covering all four studios plus hub settings. Imports default to idempotent **Smart Merge** (with an optional **Replace All** toggle) and accept both unified Hub backups and individual studio JSON exports.

## How to Run

```bash
npm install
npm run dev
```

- **Live App (GitHub Pages):** https://jamesrichardson493.github.io/GuitarPracticeHub/
- **Repository:** https://github.com/jamesrichardson493/GuitarPracticeHub
- **Local URL:** `http://localhost:5179`
- **Tests:** `npm test`
- **Production Build:** `npm run build`
