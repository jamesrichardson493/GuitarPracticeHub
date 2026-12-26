import type { AppId, LaunchMode, PracticeAppConfig } from '../types/hub';

export const PRACTICE_APPS: PracticeAppConfig[] = [
  {
    id: 'thumbforge',
    name: 'ThumbForge',
    discipline: 'Thumb Independence',
    tagline: 'Fingerstyle thumbpick independence studio with dual-voice playable tablature.',
    storageKey: 'thumbforge_progress_v1',
    totalRoutines: 30,
    totalExercises: 120,
    pillars: [
      'Boom-Chick',
      'Syncopation',
      'Travis Picking',
      'Piedmont Blues',
      'Polyrhythms',
      'Walking Bass',
    ],
    highlights: 'Dual-Voice GP Tab · Voice Isolation · 150° Pendulum',
    localMountPath: '/apps/thumbforge/',
    localDevUrl: 'http://localhost:5178',
    liveUrl: 'https://jamesrichardson493.github.io/ThumbForge/',
    repoUrl: 'https://github.com/jamesrichardson493/ThumbForge',
    accentHex: '#34d399',
    secondaryHex: '#fbbf24',
  },
  {
    id: 'funkpocket',
    name: 'FunkPocket',
    discipline: 'Rhythm Development',
    tagline: '16th-note funk rhythm guitar studio with percussive chucks and Groove Lab.',
    storageKey: 'funkpocket_progress_v1',
    totalRoutines: 30,
    totalExercises: 120,
    pillars: [
      '16th-Note Engine',
      'Classic Pockets',
      'Syncopation & Ghosts',
      'Iconic Grooves',
      'Single-Note Riffs',
      'High-Speed Stamina',
    ],
    highlights: '16th-Note GP Tab · Groove Lab · Funk Kit Metronome',
    localMountPath: '/apps/funkpocket/',
    localDevUrl: 'http://localhost:5176',
    liveUrl: 'https://jamesrichardson493.github.io/FunkPocket/',
    repoUrl: 'https://github.com/jamesrichardson493/FunkPocket',
    accentHex: '#f97316',
    secondaryHex: '#22d3ee',
  },
  {
    id: 'flatpickforge',
    name: 'FlatpickForge',
    discipline: 'Flatpicking',
    tagline: 'High-signal bluegrass flatpicking and crosspicking routines built for speed.',
    storageKey: 'flatpick-forge-progress-v1',
    totalRoutines: 24,
    totalExercises: 96,
    pillars: [
      'Crosspicking',
      'Flatpicking Speed',
      'Bluegrass Vocab',
      'Fiddle-Tune DNA',
      'Rhythm & Lead',
      'Precision & Dynamics',
    ],
    highlights: 'Strict/Economy Pick · 2&4 Bluegrass Chop · Steel-String Ref',
    localMountPath: '/apps/flatpickforge/',
    localDevUrl: 'http://localhost:5175',
    liveUrl: 'https://jamesrichardson493.github.io/FlatpickForge/',
    repoUrl: 'https://github.com/jamesrichardson493/FlatpickForge',
    accentHex: '#f59e0b',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'pentatonictarget',
    name: 'PentatonicTarget',
    discipline: 'Pentatonic Practice',
    tagline: 'Chord-tone lead guitar studio across E, A, C, G, and D with live drone.',
    storageKey: 'pentatonic-target-progress-v1',
    totalRoutines: 24,
    totalExercises: 96,
    pillars: [
      'Chord-Tone Anchors',
      'Approaches & Bends',
      'Follow Changes',
      'Major/Minor Hybrid',
      'Horizontal Neck',
      'Phrasing & Space',
    ],
    highlights: 'Synced Fretboard · Multi-Timbre Drone · 5 Essential Keys',
    localMountPath: '/apps/pentatonictarget/',
    localDevUrl: 'http://localhost:5177',
    liveUrl: 'https://jamesrichardson493.github.io/PentatonicTarget/',
    repoUrl: 'https://github.com/jamesrichardson493/PentatonicTarget',
    accentHex: '#38bdf8',
    secondaryHex: '#f59e0b',
  },
];

export const TOTAL_SUITE_ROUTINES = PRACTICE_APPS.reduce(
  (sum, app) => sum + app.totalRoutines,
  0
);

export const TOTAL_SUITE_EXERCISES = PRACTICE_APPS.reduce(
  (sum, app) => sum + app.totalExercises,
  0
);

export function getAppById(id: AppId): PracticeAppConfig {
  const found = PRACTICE_APPS.find((app) => app.id === id);
  if (!found) {
    throw new Error(`Unknown practice app id: ${id}`);
  }
  return found;
}

export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '[::1]' ||
    normalized === '::1' ||
    normalized.endsWith('.local')
  );
}

export function isSameOriginLaunch(mode: LaunchMode, hostname: string): boolean {
  if (mode === 'local-dev') {
    return false;
  }
  if (mode === 'github-pages') {
    return hostname.trim().toLowerCase() === 'jamesrichardson493.github.io';
  }
  // auto mode: mounted under /apps/<slug>/ on localhost, or same-origin Pages live
  return isLocalHostname(hostname) || hostname.trim().toLowerCase() === 'jamesrichardson493.github.io';
}

export function resolveAppUrl(
  app: PracticeAppConfig,
  mode: LaunchMode,
  hostname: string
): string {
  if (mode === 'github-pages') {
    return app.liveUrl;
  }
  if (mode === 'local-dev') {
    return app.localDevUrl;
  }
  // auto
  if (isLocalHostname(hostname)) {
    return app.localMountPath;
  }
  return app.liveUrl;
}
