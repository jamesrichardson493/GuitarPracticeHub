# Guitar Practice Hub

A unified studio command center bringing together all four guitar practice apps — **108 progressive routines (432 exercises)** — with embedded same-origin launching, cross-app progress tracking, a Daily Practice Stack runner, and unified JSON backup/restore.

## Included Studios

| Studio | Discipline | Routines | Live App |
| --- | --- | --- | --- |
| **ThumbForge** | Thumb Independence | 30 (120 exercises) | https://jamesrichardson493.github.io/ThumbForge/ |
| **FunkPocket** | Rhythm Development | 30 (120 exercises) | https://jamesrichardson493.github.io/FunkPocket/ |
| **FlatpickForge** | Flatpicking | 24 (96 exercises) | https://jamesrichardson493.github.io/FlatpickForge/ |
| **PentatonicTarget** | Pentatonic Practice | 24 (96 exercises) | https://jamesrichardson493.github.io/PentatonicTarget/ |

## Features

- **Unified Telemetry & Streak:** Reads all four studios' `localStorage` keys on the same origin (`jamesrichardson493.github.io` live, or `/apps/<slug>/` locally via Vite middleware) to compute combined time, sessions, suite mastery (`X / 108`), and daily streak.
- **Smart Pareto Next Session:** Recommends whichever studio maximizes balanced progress right now.
- **Embedded Studio Switcher:** Launch any studio inside the full-screen hub workspace with quick top-bar switching, reload, and new-tab opening.
- **Daily Practice Stack:** Build and run ordered 10-minute blocks with presets (`20-Min Quick Hit`, `30-Min Balanced`, `40-Min Full Suite`) and automatic same-day completion detection.
- **Unified Activity & Backup:** View combined session history, discipline balance bars, and export/import a single JSON backup covering all four studios plus hub settings.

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
