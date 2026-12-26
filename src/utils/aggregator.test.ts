import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../types/hub';
import {
  aggregateAllProgress,
  computeUnifiedStreak,
  exportUnifiedBackup,
  importUnifiedBackup,
  parseFlatpickForge,
  parseFunkPocket,
  parsePentatonicTarget,
  parseThumbForge,
  recommendNextApp,
  toLocalDateKey,
} from './aggregator';
import { createDefaultHubState, HUB_STORAGE_KEY } from './hubStorage';

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const FIXED_NOW = new Date(2026, 11, 25, 18, 0, 0); // 2026-12-25 local

describe('aggregator', () => {
  it('preserves YYYY-MM-DD strings without UTC timezone shifting', () => {
    expect(toLocalDateKey('2026-12-25')).toBe('2026-12-25');
  });

  it('handles missing or malformed JSON safely for all four apps', () => {
    expect(parseThumbForge('{broken', FIXED_NOW).hasData).toBe(false);
    expect(parseFunkPocket(null, FIXED_NOW).hasData).toBe(false);
    expect(parseFlatpickForge('[]', FIXED_NOW).hasData).toBe(false);
    expect(parsePentatonicTarget('"str"', FIXED_NOW).hasData).toBe(false);
  });

  it('parses populated progress payloads from all four practice apps', () => {
    const thumbRaw = JSON.stringify({
      version: 1,
      totalMinutes: 30,
      totalSessions: 3,
      currentStreak: 2,
      longestStreak: 3,
      lastPracticeDate: '2026-12-25',
      favorites: [],
      routines: {
        'bc-01': {
          completedCount: 2,
          bestBpm: 96,
          stageBestBpm: {},
          lastPracticedAt: '2026-12-25T16:00:00',
        },
        'tp-01': {
          completedCount: 1,
          bestBpm: 108,
          stageBestBpm: {},
          lastPracticedAt: '2026-12-24T15:00:00',
        },
      },
      recentSessions: [
        {
          id: 's1',
          routineId: 'bc-01',
          routineCode: 'BC-01',
          routineTitle: 'Steady Boom-Chick',
          completedAt: '2026-12-25T16:00:00',
          durationSeconds: 600,
          peakBpm: 96,
        },
      ],
    });

    const funkRaw = JSON.stringify({
      personalBests: { 'PE-01': 112 },
      completedRoutineIds: ['PE-01'],
      favoriteRoutineIds: [],
      totalPracticeSec: 1200,
      sessions: [
        {
          id: 'fp-1',
          routineId: 'PE-01',
          dateIso: '2026-12-24',
          timestamp: new Date(2026, 11, 24, 14, 0, 0).getTime(),
          durationSec: 600,
          maxBpm: 112,
          completedFull: true,
        },
      ],
      streakDays: 1,
      lastPracticeDate: '2026-12-24',
    });

    const flatpickRaw = JSON.stringify({
      sessions: [
        {
          id: 'ff-1',
          routineId: 'CP-01',
          completedAt: '2026-12-23T12:00:00',
          durationSeconds: 600,
          peakBpm: 132,
          tempoOffset: 0,
          rating: 'clean',
        },
      ],
      personalBests: { 'CP-01': 132, 'FP-01': 140 },
      favorites: [],
      preferences: {},
    });

    const pentatonicRaw = JSON.stringify({
      version: 1,
      records: {
        'CT-01': {
          completedCount: 2,
          bestBpm: 100,
          lastPracticedIso: '2026-12-22T17:30:00',
          favorite: true,
          totalMinutes: 20,
        },
      },
      streakDays: 1,
      lastPracticeDate: '2026-12-22',
      totalSessions: 2,
      totalMinutes: 20,
      keyMinutes: { E: 10, A: 10, C: 0, G: 0, D: 0 },
    });

    const storage = createMemoryStorage({
      thumbforge_progress_v1: thumbRaw,
      funkpocket_progress_v1: funkRaw,
      'flatpick-forge-progress-v1': flatpickRaw,
      'pentatonic-target-progress-v1': pentatonicRaw,
    });

    const stats = aggregateAllProgress(storage, FIXED_NOW);
    expect(stats.totalMinutes).toBe(30 + 20 + 10 + 20);
    expect(stats.totalSessions).toBe(3 + 1 + 1 + 2);
    expect(stats.completedRoutines).toBe(2 + 1 + 2 + 1);
    expect(stats.totalRoutines).toBe(108);
    expect(stats.unifiedStreakDays).toBe(4); // Dec 22, 23, 24, 25 across all 4 apps!
    expect(stats.practicedTodayIds).toEqual(['thumbforge']);
    expect(stats.recentSessions[0].appId).toBe('thumbforge');
    expect(stats.recentSessions[1].appId).toBe('funkpocket');
    expect(stats.recentSessions[2].appId).toBe('flatpickforge');
    expect(stats.recentSessions[3].appId).toBe('pentatonictarget');
  });

  it('computes unified streaks with yesterday grace period and broken gap', () => {
    expect(computeUnifiedStreak(new Set(['2026-12-24', '2026-12-23']), FIXED_NOW)).toBe(2);
    expect(computeUnifiedStreak(new Set(['2026-12-22', '2026-12-21']), FIXED_NOW)).toBe(0);
    expect(computeUnifiedStreak(new Set(['2026-12-25']), FIXED_NOW)).toBe(1);
  });

  it('recommends unstarted studio first via Pareto scoring', () => {
    const storage = createMemoryStorage({
      thumbforge_progress_v1: JSON.stringify({
        totalMinutes: 10,
        totalSessions: 1,
        lastPracticeDate: '2026-12-25',
        routines: {},
        recentSessions: [],
      }),
    });
    const stats = aggregateAllProgress(storage, FIXED_NOW);
    const rec = recommendNextApp(stats.apps, FIXED_NOW);
    expect(rec.appId).toBe('funkpocket');
  });

  it('round-trips unified backup export and import cleanly', () => {
    const hubState = createDefaultHubState(FIXED_NOW);
    hubState.dailyStack = ['flatpickforge', 'thumbforge'];
    hubState.launchMode = 'github-pages';

    const source = createMemoryStorage({
      thumbforge_progress_v1: JSON.stringify({
        version: 1,
        totalMinutes: 20,
        totalSessions: 2,
        lastPracticeDate: '2026-12-25',
        routines: {},
        recentSessions: [],
      }),
      funkpocket_progress_v1: JSON.stringify({
        personalBests: { 'PE-01': 98 },
        completedRoutineIds: ['PE-01'],
        totalPracticeSec: 600,
        sessions: [],
      }),
      [HUB_STORAGE_KEY]: JSON.stringify(hubState),
    });

    const exported = exportUnifiedBackup(source, hubState);
    const target = createMemoryStorage();
    const result = importUnifiedBackup(target, exported);

    expect(result.restoredApps).toEqual(['thumbforge', 'funkpocket']);
    expect(result.restoredHub?.dailyStack).toEqual(['flatpickforge', 'thumbforge']);
    expect(result.restoredHub?.launchMode).toBe('github-pages');

    const stats = aggregateAllProgress(target, FIXED_NOW);
    expect(stats.totalMinutes).toBe(30);
  });
});
