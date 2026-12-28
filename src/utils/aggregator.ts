import { PRACTICE_APPS, getAppById } from '../config/apps';
import type {
  AppId,
  AppTelemetry,
  HubState,
  ImportBackupResult,
  ImportMode,
  ParetoRecommendation,
  StorageLike,
  StudioImportDelta,
  UnifiedBackupBundle,
  UnifiedDashboardStats,
  UnifiedSession,
} from '../types/hub';
import { HUB_STORAGE_KEY, VALID_APP_IDS, validateHubState } from './hubStorage';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const STAGE_SUFFIXES_LOWER = ['s1', 's2', 's3', 's4'] as const;
const STAGE_SUFFIXES_UPPER = ['S1', 'S2', 'S3', 'S4'] as const;

interface NormalizedSession {
  id: string;
  lessonId: string;
  dateIso: string;
  timestamp: number;
  durationSec: number;
  maxBpm: number;
  completedFull: boolean;
  rating?: string;
}

export interface NormalizedStudioProgress {
  personalBests: Record<string, number>;
  completedLessonIds: string[];
  favoriteLessonIds: string[];
  totalPracticeSec: number;
  sessions: NormalizedSession[];
  streakDays: number;
  lastPracticeDate: string | null;
  preferences?: Record<string, unknown>;
  version?: number;
}

export function toLocalDateKey(dateOrIso: Date | string): string {
  if (typeof dateOrIso === 'string') {
    const trimmed = dateOrIso.trim();
    if (DATE_KEY_REGEX.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return formatDateParts(parsed);
  }
  return formatDateParts(dateOrIso);
}

function formatDateParts(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function diffCalendarDays(earlierKey: string, laterKey: string): number {
  const [ya, ma, da] = earlierKey.split('-').map(Number);
  const [yb, mb, db] = laterKey.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

function safeParseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isStageId(id: string): boolean {
  return /-s[1-4]$/i.test(id);
}

function normalizeLegacyId(appId: AppId, rawId: string): string {
  if (appId === 'thumbforge') {
    const lower = rawId.toLowerCase();
    return isStageId(lower) ? lower : `${lower}-s1`;
  }
  const upper = appId === 'pentatonictarget' ? rawId.toUpperCase() : rawId;
  return isStageId(upper) ? upper : `${upper}-S1`;
}

function expandLegacyParentId(appId: AppId, rawId: string): string[] {
  if (appId === 'thumbforge') {
    const lower = rawId.toLowerCase();
    if (isStageId(lower)) return [lower];
    return STAGE_SUFFIXES_LOWER.map((s) => `${lower}-${s}`);
  }
  const upper = appId === 'pentatonictarget' ? rawId.toUpperCase() : rawId;
  if (isStageId(upper)) return [upper];
  return STAGE_SUFFIXES_UPPER.map((s) => `${upper}-${s}`);
}

function expandLegacyList(appId: AppId, list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string' || !item.trim()) continue;
    out.push(...expandLegacyParentId(appId, item));
  }
  return Array.from(new Set(out));
}

function computeStreakEndingAt(dateKeys: Set<string>, endDate: string | null): number {
  if (!endDate || !DATE_KEY_REGEX.test(endDate)) return 0;
  const valid = new Set(Array.from(dateKeys).filter((k) => DATE_KEY_REGEX.test(k)));
  if (!valid.has(endDate)) return 0;
  const cursor = parseDateKeyLocal(endDate);
  let streak = 0;
  while (valid.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function sessionDedupKey(s: NormalizedSession): string {
  return s.id && s.id.trim() !== '' ? s.id : `${s.lessonId}|${s.timestamp}`;
}

export function normalizeStudioPayload(
  appId: AppId,
  obj: Record<string, unknown>
): NormalizedStudioProgress {
  // Completed lessons: only expand legacy routine fields when completedLessonIds is absent
  let completedLessonIds: string[];
  if (Array.isArray(obj.completedLessonIds)) {
    completedLessonIds = Array.from(
      new Set(obj.completedLessonIds.filter((x): x is string => typeof x === 'string' && x !== ''))
    );
  } else {
    const expanded = new Set<string>(expandLegacyList(appId, obj.completedRoutineIds));
    // ThumbForge legacy routines map
    if (obj.routines && typeof obj.routines === 'object' && !Array.isArray(obj.routines)) {
      for (const [id, val] of Object.entries(obj.routines as Record<string, unknown>)) {
        if (val && typeof val === 'object') {
          const count = (val as Record<string, unknown>).completedCount;
          if (isFiniteNonNeg(count) && count > 0) {
            for (const child of expandLegacyParentId(appId, id)) expanded.add(child);
          }
        }
      }
    }
    // PentatonicTarget legacy records map
    if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
      for (const [id, val] of Object.entries(obj.records as Record<string, unknown>)) {
        if (val && typeof val === 'object') {
          const count = (val as Record<string, unknown>).completedCount;
          if (isFiniteNonNeg(count) && count > 0) {
            for (const child of expandLegacyParentId(appId, id)) expanded.add(child);
          }
        }
      }
    }
    // FlatpickForge legacy sessions with rating
    if (appId === 'flatpickforge' && Array.isArray(obj.sessions)) {
      for (const s of obj.sessions) {
        if (!s || typeof s !== 'object') continue;
        const rec = s as Record<string, unknown>;
        if (typeof rec.routineId === 'string' && rec.rating !== 'needs-work') {
          for (const child of expandLegacyParentId(appId, rec.routineId)) expanded.add(child);
        }
      }
    }
    completedLessonIds = Array.from(expanded);
  }

  // Favorite lessons
  let favoriteLessonIds: string[];
  if (Array.isArray(obj.favoriteLessonIds)) {
    favoriteLessonIds = Array.from(
      new Set(obj.favoriteLessonIds.filter((x): x is string => typeof x === 'string' && x !== ''))
    );
  } else {
    const favs = new Set<string>();
    for (const src of [obj.favoriteRoutineIds, obj.favorites]) {
      if (!Array.isArray(src)) continue;
      for (const id of src) {
        if (typeof id === 'string' && id.trim()) {
          favs.add(normalizeLegacyId(appId, id));
        }
      }
    }
    if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
      for (const [id, val] of Object.entries(obj.records as Record<string, unknown>)) {
        if (val && typeof val === 'object' && (val as Record<string, unknown>).favorite) {
          favs.add(normalizeLegacyId(appId, id));
        }
      }
    }
    favoriteLessonIds = Array.from(favs);
  }

  // Personal bests
  const personalBests: Record<string, number> = {};
  if (obj.personalBests && typeof obj.personalBests === 'object' && !Array.isArray(obj.personalBests)) {
    for (const [k, v] of Object.entries(obj.personalBests as Record<string, unknown>)) {
      if (isFiniteNonNeg(v) && v > 0) {
        personalBests[k] = Math.max(personalBests[k] ?? 0, Math.round(v));
      }
    }
  }
  if (obj.routines && typeof obj.routines === 'object' && !Array.isArray(obj.routines)) {
    for (const val of Object.values(obj.routines as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const stageMap = (val as Record<string, unknown>).stageBestBpm;
      if (stageMap && typeof stageMap === 'object' && !Array.isArray(stageMap)) {
        for (const [sid, bpm] of Object.entries(stageMap as Record<string, unknown>)) {
          if (isFiniteNonNeg(bpm) && bpm > 0) {
            personalBests[sid] = Math.max(personalBests[sid] ?? 0, Math.round(bpm));
          }
        }
      }
    }
  }
  if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
    for (const [id, val] of Object.entries(obj.records as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const bpm = (val as Record<string, unknown>).bestBpm;
      if (isFiniteNonNeg(bpm) && bpm > 0) {
        const key = normalizeLegacyId(appId, id);
        personalBests[key] = Math.max(personalBests[key] ?? 0, Math.round(bpm));
      }
    }
  }

  // Sessions
  const rawSessions: unknown[] = Array.isArray(obj.sessions)
    ? obj.sessions
    : Array.isArray(obj.recentSessions)
      ? obj.recentSessions
      : [];

  const sessions: NormalizedSession[] = [];
  for (const item of rawSessions) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const lessonId =
      typeof s.lessonId === 'string' && s.lessonId
        ? s.lessonId
        : typeof s.routineId === 'string' && s.routineId
          ? normalizeLegacyId(appId, s.routineId)
          : '';
    if (!lessonId) continue;

    const completedAt = typeof s.completedAt === 'string' ? s.completedAt : '';
    const dateIso =
      typeof s.dateIso === 'string' && DATE_KEY_REGEX.test(s.dateIso)
        ? s.dateIso
        : completedAt
          ? toLocalDateKey(completedAt)
          : typeof s.timestamp === 'number' && Number.isFinite(s.timestamp) && s.timestamp > 0
            ? toLocalDateKey(new Date(s.timestamp))
            : '';

    const timestamp =
      typeof s.timestamp === 'number' && Number.isFinite(s.timestamp)
        ? s.timestamp
        : completedAt
          ? Date.parse(completedAt) || 0
          : dateIso
            ? parseDateKeyLocal(dateIso).getTime()
            : 0;

    const durationSec = isFiniteNonNeg(s.durationSec)
      ? Math.floor(s.durationSec)
      : isFiniteNonNeg(s.durationSeconds)
        ? Math.floor(s.durationSeconds)
        : 0;

    const maxBpm = isFiniteNonNeg(s.maxBpm)
      ? Math.round(s.maxBpm)
      : isFiniteNonNeg(s.peakBpm)
        ? Math.round(s.peakBpm)
        : 0;

    const completedFull =
      typeof s.completedFull === 'boolean'
        ? s.completedFull
        : s.rating !== undefined
          ? s.rating !== 'needs-work'
          : Boolean(completedAt);

    sessions.push({
      id: typeof s.id === 'string' && s.id ? s.id : `${lessonId}-${timestamp}`,
      lessonId,
      dateIso,
      timestamp,
      durationSec,
      maxBpm,
      completedFull,
      rating: typeof s.rating === 'string' ? s.rating : undefined,
    });
  }

  sessions.sort((a, b) => {
    if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
    return b.dateIso.localeCompare(a.dateIso);
  });

  const sessionDurationSum = sessions.reduce((sum, s) => sum + s.durationSec, 0);
  const totalPracticeSec = isFiniteNonNeg(obj.totalPracticeSec)
    ? Math.floor(obj.totalPracticeSec)
    : isFiniteNonNeg(obj.totalMinutes)
      ? Math.floor(obj.totalMinutes * 60)
      : sessionDurationSum;

  const dateKeys = new Set<string>();
  if (typeof obj.lastPracticeDate === 'string') {
    const k = toLocalDateKey(obj.lastPracticeDate);
    if (k) dateKeys.add(k);
  }
  for (const s of sessions) {
    if (s.dateIso) dateKeys.add(s.dateIso);
  }
  if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
    for (const val of Object.values(obj.records as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const iso = (val as Record<string, unknown>).lastPracticedIso;
      if (typeof iso === 'string') {
        const k = toLocalDateKey(iso);
        if (k) dateKeys.add(k);
      }
    }
  }
  if (obj.routines && typeof obj.routines === 'object' && !Array.isArray(obj.routines)) {
    for (const val of Object.values(obj.routines as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const iso = (val as Record<string, unknown>).lastPracticedAt;
      if (typeof iso === 'string') {
        const k = toLocalDateKey(iso);
        if (k) dateKeys.add(k);
      }
    }
  }

  const validDates = Array.from(dateKeys)
    .filter((k) => DATE_KEY_REGEX.test(k))
    .sort();
  const lastPracticeDate = validDates.length > 0 ? validDates[validDates.length - 1] : null;

  const streakDays = isFiniteNonNeg(obj.streakDays)
    ? Math.floor(obj.streakDays)
    : isFiniteNonNeg(obj.currentStreak)
      ? Math.floor(obj.currentStreak)
      : computeStreakEndingAt(dateKeys, lastPracticeDate);

  const normalized: NormalizedStudioProgress = {
    personalBests,
    completedLessonIds,
    favoriteLessonIds,
    totalPracticeSec,
    sessions: sessions.slice(0, 120),
    streakDays,
    lastPracticeDate,
  };

  if (appId === 'flatpickforge' && obj.preferences && typeof obj.preferences === 'object') {
    normalized.preferences = { ...(obj.preferences as Record<string, unknown>) };
  }
  if (appId === 'pentatonictarget') {
    normalized.version = 1;
  }

  return normalized;
}

function toSerializableStudioPayload(
  appId: AppId,
  data: NormalizedStudioProgress
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    personalBests: data.personalBests,
    completedLessonIds: data.completedLessonIds,
    favoriteLessonIds: data.favoriteLessonIds,
    totalPracticeSec: data.totalPracticeSec,
    sessions: data.sessions.map((s) => ({
      id: s.id,
      lessonId: s.lessonId,
      dateIso: s.dateIso,
      timestamp: s.timestamp,
      durationSec: s.durationSec,
      maxBpm: s.maxBpm,
      completedFull: s.completedFull,
    })),
    streakDays: data.streakDays,
    lastPracticeDate: data.lastPracticeDate,
  };
  if (appId === 'pentatonictarget') {
    base.version = 1;
  }
  if (appId === 'flatpickforge' && data.preferences) {
    base.preferences = data.preferences;
  }
  return base;
}

function emptyNormalized(appId: AppId): NormalizedStudioProgress {
  return {
    personalBests: {},
    completedLessonIds: [],
    favoriteLessonIds: [],
    totalPracticeSec: 0,
    sessions: [],
    streakDays: 0,
    lastPracticeDate: null,
    ...(appId === 'pentatonictarget' ? { version: 1 } : {}),
  };
}

export function mergeNormalizedStudioPayload(
  appId: AppId,
  existingObj: Record<string, unknown> | null,
  incomingObj: Record<string, unknown>
): { merged: NormalizedStudioProgress; delta: StudioImportDelta } {
  const existing = existingObj ? normalizeStudioPayload(appId, existingObj) : emptyNormalized(appId);
  const incoming = normalizeStudioPayload(appId, incomingObj);

  const prevCompletedSet = new Set(existing.completedLessonIds);
  const completedSet = new Set([...existing.completedLessonIds, ...incoming.completedLessonIds]);
  const completedLessonIds = Array.from(completedSet);
  const addedCompleted = completedLessonIds.length - prevCompletedSet.size;

  const favoriteLessonIds = Array.from(
    new Set([...existing.favoriteLessonIds, ...incoming.favoriteLessonIds])
  );

  const personalBests: Record<string, number> = {};
  let improvedBests = 0;
  for (const [key, val] of Object.entries(existing.personalBests)) {
    if (isFiniteNonNeg(val) && val > 0) personalBests[key] = Math.round(val);
  }
  for (const [key, val] of Object.entries(incoming.personalBests)) {
    if (isFiniteNonNeg(val) && val > 0) {
      const rounded = Math.round(val);
      const prev = personalBests[key] ?? 0;
      if (rounded > prev) {
        if (prev > 0) improvedBests += 1;
        personalBests[key] = rounded;
      }
    }
  }

  const sessionMap = new Map<string, NormalizedSession>();
  const existingKeys = new Set<string>();
  for (const s of existing.sessions) {
    const k = sessionDedupKey(s);
    existingKeys.add(k);
    sessionMap.set(k, s);
  }

  let addedSessions = 0;
  let addedSec = 0;
  for (const s of incoming.sessions) {
    const k = sessionDedupKey(s);
    const prev = sessionMap.get(k);
    if (!prev) {
      sessionMap.set(k, s);
      if (!existingKeys.has(k)) {
        addedSessions += 1;
        addedSec += Math.max(0, Math.floor(s.durationSec));
      }
    } else {
      sessionMap.set(k, {
        ...prev,
        durationSec: Math.max(prev.durationSec, s.durationSec),
        maxBpm: Math.max(prev.maxBpm, s.maxBpm),
        completedFull: prev.completedFull || s.completedFull,
        timestamp: Math.max(prev.timestamp, s.timestamp),
        dateIso: prev.dateIso >= s.dateIso ? prev.dateIso : s.dateIso,
      });
    }
  }

  const sessions = Array.from(sessionMap.values())
    .sort((a, b) => {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      return b.dateIso.localeCompare(a.dateIso);
    })
    .slice(0, 120);

  const totalPracticeSec = Math.max(
    existing.totalPracticeSec + addedSec,
    incoming.totalPracticeSec
  );

  const dateKeys = new Set<string>();
  if (existing.lastPracticeDate) dateKeys.add(existing.lastPracticeDate);
  if (incoming.lastPracticeDate) dateKeys.add(incoming.lastPracticeDate);
  for (const s of sessionMap.values()) {
    if (s.dateIso) dateKeys.add(s.dateIso);
  }
  const validDates = Array.from(dateKeys)
    .filter((k) => DATE_KEY_REGEX.test(k))
    .sort();
  const lastPracticeDate = validDates.length > 0 ? validDates[validDates.length - 1] : null;
  const computedStreak = computeStreakEndingAt(dateKeys, lastPracticeDate);
  const streakDays = Math.max(existing.streakDays, incoming.streakDays, computedStreak);

  const merged: NormalizedStudioProgress = {
    personalBests,
    completedLessonIds,
    favoriteLessonIds,
    totalPracticeSec,
    sessions,
    streakDays,
    lastPracticeDate,
  };

  if (appId === 'flatpickforge' && (existing.preferences || incoming.preferences)) {
    merged.preferences = {
      ...(incoming.preferences ?? {}),
      ...(existing.preferences ?? {}),
    };
  }
  if (appId === 'pentatonictarget') {
    merged.version = 1;
  }

  return {
    merged,
    delta: {
      appId,
      addedCompleted,
      addedSessions,
      improvedBests,
      totalCompleted: completedLessonIds.length,
      mode: 'merge',
    },
  };
}

function emptyTelemetry(appId: AppId): AppTelemetry {
  const app = getAppById(appId);
  return {
    appId,
    hasData: false,
    totalMinutes: 0,
    totalSessions: 0,
    completedLessons: 0,
    totalLessons: app.totalLessons,
    favoriteLessons: 0,
    streakDays: 0,
    peakBpm: 0,
    lastPracticedDateKey: null,
    practicedToday: false,
    practiceDateKeys: [],
    recentSessions: [],
  };
}

export function parseStudioProgress(
  appId: AppId,
  raw: string | null,
  now = new Date()
): AppTelemetry {
  const app = getAppById(appId);
  const todayKey = toLocalDateKey(now);
  const obj = safeParseJson(raw);
  if (!obj) return emptyTelemetry(appId);

  const data = normalizeStudioPayload(appId, obj);

  const dateKeys = new Set<string>();
  if (data.lastPracticeDate && DATE_KEY_REGEX.test(data.lastPracticeDate)) {
    dateKeys.add(data.lastPracticeDate);
  }

  let peakBpm = 0;
  for (const bpm of Object.values(data.personalBests)) {
    if (bpm > peakBpm) peakBpm = bpm;
  }

  const recentSessions: UnifiedSession[] = data.sessions.map((s) => {
    if (s.dateIso && DATE_KEY_REGEX.test(s.dateIso)) {
      dateKeys.add(s.dateIso);
    }
    if (s.maxBpm > peakBpm) peakBpm = s.maxBpm;

    return {
      id: `${appId}-${s.id}`,
      appId,
      appName: app.name,
      accentHex: app.accentHex,
      label: s.lessonId,
      timestampMs: s.timestamp,
      dateKey: s.dateIso,
      durationMinutes: s.durationSec > 0 ? Math.max(1, Math.round(s.durationSec / 60)) : 0,
      peakBpm: s.maxBpm,
      completedFull: s.completedFull,
      rating: s.rating,
    };
  });

  const practiceDateKeys = Array.from(dateKeys)
    .filter((k) => DATE_KEY_REGEX.test(k))
    .sort();
  const lastPracticedDateKey =
    practiceDateKeys.length > 0 ? practiceDateKeys[practiceDateKeys.length - 1] : null;

  return {
    appId,
    hasData: true,
    totalMinutes: Math.round(data.totalPracticeSec / 60),
    totalSessions: data.sessions.length,
    completedLessons: Math.min(app.totalLessons, data.completedLessonIds.length),
    totalLessons: app.totalLessons,
    favoriteLessons: data.favoriteLessonIds.length,
    streakDays: data.streakDays,
    peakBpm: Math.round(peakBpm),
    lastPracticedDateKey,
    practicedToday: practiceDateKeys.includes(todayKey),
    practiceDateKeys,
    recentSessions,
  };
}

export function computeUnifiedStreak(dateKeys: Set<string>, now = new Date()): number {
  const validKeys = new Set(Array.from(dateKeys).filter((k) => DATE_KEY_REGEX.test(k)));
  if (validKeys.size === 0) return 0;

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(cursor);

  // Grace period: if user hasn't practiced today yet, keep streak alive from yesterday
  if (!validKeys.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!validKeys.has(toLocalDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (validKeys.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function recommendNextApp(
  telemetries: AppTelemetry[],
  now = new Date()
): ParetoRecommendation {
  const todayKey = toLocalDateKey(now);
  const hasAnyUnpracticedToday = telemetries.some((t) => !t.practicedToday);

  let best = telemetries[0];
  let bestScore = -Infinity;
  let bestReason = 'Start with a focused lesson to anchor today’s guitar practice.';

  for (const t of telemetries) {
    const app = getAppById(t.appId);
    const completionRatio = t.totalLessons > 0 ? t.completedLessons / t.totalLessons : 0;
    const isStarted = t.completedLessons > 0 || t.totalSessions > 0;

    let score = 0;
    if (!isStarted) {
      score += 120;
    }
    score += (1 - completionRatio) * 50;

    if (!t.lastPracticedDateKey) {
      score += 35;
    } else {
      const daysAgo = Math.max(0, diffCalendarDays(t.lastPracticedDateKey, todayKey));
      score += Math.min(40, daysAgo * 6);
    }

    if (t.practicedToday && hasAnyUnpracticedToday) {
      score -= 60;
    }

    if (score > bestScore) {
      bestScore = score;
      best = t;

      if (!isStarted) {
        bestReason = `You haven't mastered any lessons in ${app.name} yet — a quick ${app.discipline.toLowerCase()} drill unlocks balanced growth.`;
      } else if (t.lastPracticedDateKey) {
        const daysAgo = Math.max(0, diffCalendarDays(t.lastPracticedDateKey, todayKey));
        if (daysAgo >= 2) {
          bestReason = `${app.discipline} hasn't been hit in ${daysAgo} days (${t.completedLessons}/${t.totalLessons} lessons mastered).`;
        } else {
          bestReason = `Lowest mastery gap right now: ${app.name} is at ${Math.round(completionRatio * 100)}% (${t.completedLessons}/${t.totalLessons} lessons).`;
        }
      } else {
        bestReason = `${app.name} offers the highest leverage next drill (${t.completedLessons}/${t.totalLessons} lessons mastered).`;
      }
    }
  }

  return {
    appId: best.appId,
    reason: bestReason,
  };
}

export function aggregateAllProgress(
  storage: StorageLike,
  now = new Date()
): UnifiedDashboardStats {
  const apps: AppTelemetry[] = PRACTICE_APPS.map((app) =>
    parseStudioProgress(app.id, storage.getItem(app.storageKey), now)
  );

  const allDateKeys = new Set<string>();
  const allSessions: UnifiedSession[] = [];
  let totalMinutes = 0;
  let totalSessions = 0;
  let completedLessons = 0;
  let totalLessons = 0;
  const practicedTodayIds: AppId[] = [];

  for (const t of apps) {
    totalMinutes += t.totalMinutes;
    totalSessions += t.totalSessions;
    completedLessons += t.completedLessons;
    totalLessons += t.totalLessons;
    if (t.practicedToday) {
      practicedTodayIds.push(t.appId);
    }
    for (const key of t.practiceDateKeys) {
      allDateKeys.add(key);
    }
    allSessions.push(...t.recentSessions);
  }

  allSessions.sort((a, b) => b.timestampMs - a.timestampMs);

  return {
    apps,
    totalMinutes,
    totalSessions,
    unifiedStreakDays: computeUnifiedStreak(allDateKeys, now),
    completedLessons,
    totalLessons,
    recentSessions: allSessions.slice(0, 40),
    recommendation: recommendNextApp(apps, now),
    practicedTodayIds,
  };
}

export function detectSingleStudioAppId(obj: Record<string, unknown>): AppId | null {
  if (typeof obj.appId === 'string' && VALID_APP_IDS.includes(obj.appId as AppId)) {
    return obj.appId as AppId;
  }

  // Unique schema markers
  if (obj.preferences && typeof obj.preferences === 'object') {
    return 'flatpickforge';
  }
  if (obj.version === 1 && obj.records && typeof obj.records === 'object') {
    return 'pentatonictarget';
  }
  if (obj.routines && typeof obj.routines === 'object') {
    return 'thumbforge';
  }

  // Lesson ID prefix/casing heuristics
  const candidateIds: string[] = [];
  for (const key of ['completedLessonIds', 'favoriteLessonIds', 'completedRoutineIds', 'favoriteRoutineIds', 'favorites']) {
    const arr = obj[key];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === 'string') candidateIds.push(item);
      }
    }
  }
  if (obj.personalBests && typeof obj.personalBests === 'object' && !Array.isArray(obj.personalBests)) {
    candidateIds.push(...Object.keys(obj.personalBests as Record<string, unknown>));
  }
  if (Array.isArray(obj.sessions)) {
    for (const s of obj.sessions) {
      if (!s || typeof s !== 'object') continue;
      const rec = s as Record<string, unknown>;
      if (typeof rec.lessonId === 'string') candidateIds.push(rec.lessonId);
      else if (typeof rec.routineId === 'string') candidateIds.push(rec.routineId);
    }
  }

  const votes: Record<AppId, number> = {
    thumbforge: 0,
    funkpocket: 0,
    flatpickforge: 0,
    pentatonictarget: 0,
  };

  for (const id of candidateIds) {
    if (/-s[1-4]$/.test(id) || /^(bc|sy|tp|pb|pr|wm)-/.test(id)) {
      votes.thumbforge += 1;
    } else if (/^(PE|CF|IG|SR|HS|SY)-/.test(id)) {
      votes.funkpocket += 1;
    } else if (/^(CP|FP|BV|FT|RL|PR)-/.test(id)) {
      votes.flatpickforge += 1;
    } else if (/^(CT|AP|CH|HY|HN|PH)-/.test(id)) {
      votes.pentatonictarget += 1;
    }
  }

  let bestApp: AppId | null = null;
  let bestCount = 0;
  for (const appId of VALID_APP_IDS) {
    if (votes[appId] > bestCount) {
      bestCount = votes[appId];
      bestApp = appId;
    }
  }

  if (bestApp) return bestApp;
  if (obj.version === 1 && !obj.bundleType) {
    return 'pentatonictarget';
  }
  return null;
}

export function exportUnifiedBackup(storage: StorageLike, hubState: HubState): string {
  const appsPayload: Partial<Record<AppId, unknown>> = {};
  for (const app of PRACTICE_APPS) {
    const raw = storage.getItem(app.storageKey);
    if (!raw) continue;
    try {
      appsPayload[app.id] = JSON.parse(raw) as unknown;
    } catch {
      // skip unparseable payload
    }
  }

  const bundle: UnifiedBackupBundle = {
    bundleType: 'guitar-practice-hub-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    apps: appsPayload,
    hubState,
  };

  return JSON.stringify(bundle, null, 2);
}

export function importUnifiedBackup(
  storage: StorageLike,
  jsonText: string,
  mode: ImportMode = 'merge',
  now = new Date()
): ImportBackupResult {
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup file: expected a JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  const deltas: StudioImportDelta[] = [];

  const isUnified = obj.bundleType === 'guitar-practice-hub-backup' && obj.version === 1;

  if (isUnified) {
    if (obj.apps && typeof obj.apps === 'object' && !Array.isArray(obj.apps)) {
      const appsObj = obj.apps as Record<string, unknown>;
      for (const app of PRACTICE_APPS) {
        const incomingRaw = appsObj[app.id];
        if (!incomingRaw || typeof incomingRaw !== 'object' || Array.isArray(incomingRaw)) {
          continue;
        }
        const incomingObj = incomingRaw as Record<string, unknown>;
        if (mode === 'replace') {
          const normalized = normalizeStudioPayload(app.id, incomingObj);
          storage.setItem(app.storageKey, JSON.stringify(toSerializableStudioPayload(app.id, normalized)));
          deltas.push({
            appId: app.id,
            addedCompleted: normalized.completedLessonIds.length,
            addedSessions: normalized.sessions.length,
            improvedBests: 0,
            totalCompleted: normalized.completedLessonIds.length,
            mode: 'replace',
          });
        } else {
          const existingObj = safeParseJson(storage.getItem(app.storageKey));
          const { merged, delta } = mergeNormalizedStudioPayload(app.id, existingObj, incomingObj);
          storage.setItem(app.storageKey, JSON.stringify(toSerializableStudioPayload(app.id, merged)));
          deltas.push(delta);
        }
      }
    }

    let restoredHub: HubState | null = null;
    if (obj.hubState && typeof obj.hubState === 'object') {
      const incomingHub = validateHubState(obj.hubState, now);
      if (mode === 'replace') {
        restoredHub = incomingHub;
      } else {
        const existingHubRaw = safeParseJson(storage.getItem(HUB_STORAGE_KEY));
        const existingHub = existingHubRaw ? validateHubState(existingHubRaw, now) : incomingHub;
        const todayKey = toLocalDateKey(now);
        const existingChecked =
          existingHub.manualCheckedToday.dateKey === todayKey
            ? existingHub.manualCheckedToday.appIds
            : [];
        const incomingChecked =
          incomingHub.manualCheckedToday.dateKey === todayKey
            ? incomingHub.manualCheckedToday.appIds
            : [];
        restoredHub = {
          version: 1,
          launchMode: existingHub.launchMode,
          dailyStack:
            existingHub.dailyStack.length > 0 ? existingHub.dailyStack : incomingHub.dailyStack,
          manualCheckedToday: {
            dateKey: todayKey,
            appIds: Array.from(new Set([...existingChecked, ...incomingChecked])),
          },
        };
      }
      storage.setItem(HUB_STORAGE_KEY, JSON.stringify(restoredHub));
    }

    return { sourceKind: 'unified-hub', deltas, restoredHub };
  }

  // Fallback: single-studio JSON export
  const detectedAppId = detectSingleStudioAppId(obj);
  if (!detectedAppId) {
    throw new Error(
      'Unrecognized backup format. Expected a Guitar Practice Hub backup or an export from ThumbForge, FunkPocket, FlatpickForge, or PentatonicTarget.'
    );
  }

  const app = getAppById(detectedAppId);
  if (mode === 'replace') {
    const normalized = normalizeStudioPayload(detectedAppId, obj);
    storage.setItem(
      app.storageKey,
      JSON.stringify(toSerializableStudioPayload(detectedAppId, normalized))
    );
    deltas.push({
      appId: detectedAppId,
      addedCompleted: normalized.completedLessonIds.length,
      addedSessions: normalized.sessions.length,
      improvedBests: 0,
      totalCompleted: normalized.completedLessonIds.length,
      mode: 'replace',
    });
  } else {
    const existingObj = safeParseJson(storage.getItem(app.storageKey));
    const { merged, delta } = mergeNormalizedStudioPayload(detectedAppId, existingObj, obj);
    storage.setItem(
      app.storageKey,
      JSON.stringify(toSerializableStudioPayload(detectedAppId, merged))
    );
    deltas.push(delta);
  }

  return { sourceKind: 'single-studio', deltas, restoredHub: null };
}
