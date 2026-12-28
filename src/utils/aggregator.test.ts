import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../types/hub';
import {
  aggregateAllProgress,
  computeUnifiedStreak,
  detectSingleStudioAppId,
  exportUnifiedBackup,
  importUnifiedBackup,
  parseStudioProgress,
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

const FIXED_NOW = new Date(2026, 11, 28, 18, 0, 0); // 2026-12-28 local

describe('aggregator & smart-merge backup', () => {
  it('preserves YYYY-MM-DD strings without UTC timezone shifting', () => {
    expect(toLocalDateKey('2026-12-28')).toBe('2026-12-28');
  });

  it('handles missing or malformed JSON safely for all four apps', () => {
    expect(parseStudioProgress('thumbforge', '{broken', FIXED_NOW).hasData).toBe(false);
    expect(parseStudioProgress('funkpocket', null, FIXED_NOW).hasData).toBe(false);
    expect(parseStudioProgress('flatpickforge', '[]', FIXED_NOW).hasData).toBe(false);
    expect(parseStudioProgress('pentatonictarget', '"str"', FIXED_NOW).hasData).toBe(false);
  });

  it('parses the refactored 432-lesson mastery schema across all four studios including mark-complete with 0 sessions', () => {
    const thumbRaw = JSON.stringify({
      completedLessonIds: ['bc-01-s1', 'bc-01-s2', 'tp-01-s1'],
      favoriteLessonIds: ['bc-01-s1'],
      personalBests: { 'bc-01-s1': 98 },
      totalPracticeSec: 0,
      sessions: [], // User only clicked "Mark Complete" — no timed session yet!
      streakDays: 1,
      lastPracticeDate: '2026-12-28',
    });

    const funkRaw = JSON.stringify({
      completedLessonIds: ['PE-01-S1', 'PE-01-S2'],
      favoriteLessonIds: ['PE-01-S2'],
      personalBests: { 'PE-01-S1': 112 },
      totalPracticeSec: 1200,
      sessions: [
        {
          id: 'fp-1',
          lessonId: 'PE-01-S1',
          dateIso: '2026-12-27',
          timestamp: new Date(2026, 11, 27, 14, 0, 0).getTime(),
          durationSec: 600,
          maxBpm: 112,
          completedFull: true,
        },
      ],
      streakDays: 1,
      lastPracticeDate: '2026-12-27',
    });

    const flatpickRaw = JSON.stringify({
      completedLessonIds: ['CP-01-S1'],
      favoriteLessonIds: [],
      personalBests: { 'CP-01-S1': 142 },
      totalPracticeSec: 600,
      sessions: [
        {
          id: 'ff-1',
          lessonId: 'CP-01-S1',
          dateIso: '2026-12-26',
          timestamp: new Date(2026, 11, 26, 12, 0, 0).getTime(),
          durationSec: 600,
          maxBpm: 142,
          completedFull: true,
        },
      ],
      streakDays: 1,
      lastPracticeDate: '2026-12-26',
      preferences: { pickingStyle: 'strict' },
    });

    const pentatonicRaw = JSON.stringify({
      version: 1,
      completedLessonIds: ['CT-01-S1', 'CT-01-S2', 'CT-01-S3', 'AP-01-S1'],
      favoriteLessonIds: ['CT-01-S1'],
      personalBests: { 'CT-01-S1': 104 },
      totalPracticeSec: 900,
      sessions: [
        {
          id: 'pt-1',
          lessonId: 'CT-01-S1',
          dateIso: '2026-12-25',
          timestamp: new Date(2026, 11, 25, 17, 30, 0).getTime(),
          durationSec: 900,
          maxBpm: 104,
          completedFull: true,
        },
      ],
      streakDays: 1,
      lastPracticeDate: '2026-12-25',
    });

    const storage = createMemoryStorage({
      thumbforge_progress_v1: thumbRaw,
      funkpocket_progress_v1: funkRaw,
      'flatpick-forge-progress-v1': flatpickRaw,
      'pentatonic-target-progress-v1': pentatonicRaw,
    });

    const stats = aggregateAllProgress(storage, FIXED_NOW);
    expect(stats.completedLessons).toBe(3 + 2 + 1 + 4);
    expect(stats.totalLessons).toBe(432);
    expect(stats.totalMinutes).toBe(0 + 20 + 10 + 15);
    expect(stats.totalSessions).toBe(0 + 1 + 1 + 1);
    expect(stats.unifiedStreakDays).toBe(4); // Dec 25, 26, 27, 28
    expect(stats.practicedTodayIds).toEqual(['thumbforge']); // recognized despite 0 sessions!
    expect(stats.recentSessions[0].appId).toBe('funkpocket');
    expect(stats.recentSessions[1].appId).toBe('flatpickforge');
    expect(stats.recentSessions[2].appId).toBe('pentatonictarget');
  });

  it('remains backwards-compatible with legacy v1 payloads', () => {
    const legacyThumb = JSON.stringify({
      version: 1,
      totalMinutes: 20,
      currentStreak: 2,
      lastPracticeDate: '2026-12-28',
      routines: {
        'bc-01': {
          completedCount: 1,
          bestBpm: 96,
          stageBestBpm: { 'bc-01-s1': 96 },
          lastPracticedAt: '2026-12-28T10:00:00',
        },
      },
      recentSessions: [
        {
          id: 'leg-1',
          routineId: 'bc-01',
          completedAt: '2026-12-28T10:00:00',
          durationSeconds: 600,
          peakBpm: 96,
        },
      ],
    });
    const parsed = parseStudioProgress('thumbforge', legacyThumb, FIXED_NOW);
    expect(parsed.completedLessons).toBe(4);
    expect(parsed.totalMinutes).toBe(20);
    expect(parsed.peakBpm).toBe(96);
    expect(parsed.practicedToday).toBe(true);
  });

  it('computes unified streaks with yesterday grace period and broken gap', () => {
    expect(computeUnifiedStreak(new Set(['2026-12-27', '2026-12-26']), FIXED_NOW)).toBe(2);
    expect(computeUnifiedStreak(new Set(['2026-12-25', '2026-12-24']), FIXED_NOW)).toBe(0);
    expect(computeUnifiedStreak(new Set(['2026-12-28']), FIXED_NOW)).toBe(1);
  });

  it('recommends unstarted studio first via Pareto scoring', () => {
    const storage = createMemoryStorage({
      thumbforge_progress_v1: JSON.stringify({
        completedLessonIds: ['bc-01-s1'],
        totalPracticeSec: 0,
        lastPracticeDate: '2026-12-28',
        sessions: [],
      }),
    });
    const stats = aggregateAllProgress(storage, FIXED_NOW);
    const rec = recommendNextApp(stats.apps, FIXED_NOW);
    expect(rec.appId).toBe('funkpocket');
  });

  it('smart-merges unified backups across two devices idempotently and supports replace mode', () => {
    const hubA = createDefaultHubState(FIXED_NOW);
    hubA.dailyStack = ['flatpickforge', 'thumbforge'];
    hubA.launchMode = 'github-pages';

    const deviceA = createMemoryStorage({
      thumbforge_progress_v1: JSON.stringify({
        completedLessonIds: ['bc-01-s1'],
        favoriteLessonIds: ['bc-01-s1'],
        personalBests: { 'bc-01-s1': 90 },
        totalPracticeSec: 300,
        sessions: [
          {
            id: 'tf-a1',
            lessonId: 'bc-01-s1',
            dateIso: '2026-12-27',
            timestamp: 1000,
            durationSec: 300,
            maxBpm: 90,
            completedFull: true,
          },
        ],
        streakDays: 1,
        lastPracticeDate: '2026-12-27',
      }),
      [HUB_STORAGE_KEY]: JSON.stringify(hubA),
    });

    const hubB = createDefaultHubState(FIXED_NOW);
    hubB.dailyStack = ['pentatonictarget'];
    const deviceB = createMemoryStorage({
      thumbforge_progress_v1: JSON.stringify({
        completedLessonIds: ['tp-01-s2'],
        favoriteLessonIds: ['tp-01-s2'],
        personalBests: { 'bc-01-s1': 105, 'tp-01-s2': 112 },
        totalPracticeSec: 420,
        sessions: [
          {
            id: 'tf-b1',
            lessonId: 'tp-01-s2',
            dateIso: '2026-12-28',
            timestamp: 2000,
            durationSec: 420,
            maxBpm: 112,
            completedFull: true,
          },
        ],
        streakDays: 1,
        lastPracticeDate: '2026-12-28',
      }),
      funkpocket_progress_v1: JSON.stringify({
        completedLessonIds: ['PE-01-S1'],
        favoriteLessonIds: [],
        personalBests: { 'PE-01-S1': 98 },
        totalPracticeSec: 600,
        sessions: [],
        streakDays: 1,
        lastPracticeDate: '2026-12-28',
      }),
      [HUB_STORAGE_KEY]: JSON.stringify(hubB),
    });

    const exportedB = exportUnifiedBackup(deviceB, hubB);
    const mergeResult = importUnifiedBackup(deviceA, exportedB, 'merge', FIXED_NOW);
    expect(mergeResult.sourceKind).toBe('unified-hub');
    expect(mergeResult.restoredHub?.launchMode).toBe('github-pages'); // keeps local launchMode
    expect(mergeResult.restoredHub?.dailyStack).toEqual(['flatpickforge', 'thumbforge']); // keeps local stack

    const tfDelta = mergeResult.deltas.find((d) => d.appId === 'thumbforge')!;
    expect(tfDelta.addedCompleted).toBe(1);
    expect(tfDelta.addedSessions).toBe(1);
    expect(tfDelta.improvedBests).toBe(1);
    expect(tfDelta.totalCompleted).toBe(2);

    const statsAfterMerge = aggregateAllProgress(deviceA, FIXED_NOW);
    expect(statsAfterMerge.completedLessons).toBe(3); // bc-01-s1 + tp-01-s2 + PE-01-S1
    expect(statsAfterMerge.totalMinutes).toBe(Math.round((720 + 600) / 60));
    expect(statsAfterMerge.unifiedStreakDays).toBe(2);

    // Re-importing the same backup must be idempotent
    const secondMerge = importUnifiedBackup(deviceA, exportedB, 'merge', FIXED_NOW);
    const tfDelta2 = secondMerge.deltas.find((d) => d.appId === 'thumbforge')!;
    expect(tfDelta2.addedCompleted).toBe(0);
    expect(tfDelta2.addedSessions).toBe(0);
    expect(tfDelta2.improvedBests).toBe(0);
    expect(aggregateAllProgress(deviceA, FIXED_NOW).totalMinutes).toBe(statsAfterMerge.totalMinutes);

    // Replace mode overwrites cleanly
    importUnifiedBackup(deviceA, exportedB, 'replace', FIXED_NOW);
    const statsAfterReplace = aggregateAllProgress(deviceA, FIXED_NOW);
    expect(statsAfterReplace.completedLessons).toBe(2); // only tp-01-s2 + PE-01-S1 from B
  });

  it('auto-detects and smart-merges single-studio JSON exports into the Hub', () => {
    expect(detectSingleStudioAppId({ appId: 'funkpocket', completedLessonIds: [] })).toBe(
      'funkpocket'
    );
    expect(detectSingleStudioAppId({ completedLessonIds: ['bc-01-s1'] })).toBe('thumbforge');
    expect(detectSingleStudioAppId({ completedLessonIds: ['PE-01-S1'] })).toBe('funkpocket');
    expect(detectSingleStudioAppId({ completedLessonIds: ['CP-01-S1'] })).toBe('flatpickforge');
    expect(detectSingleStudioAppId({ completedLessonIds: ['CT-01-S1'] })).toBe('pentatonictarget');
    expect(detectSingleStudioAppId({ preferences: { pickingStyle: 'strict' } })).toBe(
      'flatpickforge'
    );

    const hubStorage = createMemoryStorage();
    const singleExport = JSON.stringify({
      appId: 'pentatonictarget',
      version: 1,
      completedLessonIds: ['CT-01-S1', 'CT-01-S2'],
      favoriteLessonIds: ['CT-01-S1'],
      personalBests: { 'CT-01-S1': 110 },
      totalPracticeSec: 300,
      sessions: [],
      streakDays: 1,
      lastPracticeDate: '2026-12-28',
    });

    const res = importUnifiedBackup(hubStorage, singleExport, 'merge', FIXED_NOW);
    expect(res.sourceKind).toBe('single-studio');
    expect(res.deltas).toHaveLength(1);
    expect(res.deltas[0].appId).toBe('pentatonictarget');
    expect(aggregateAllProgress(hubStorage, FIXED_NOW).completedLessons).toBe(2);
  });
});
