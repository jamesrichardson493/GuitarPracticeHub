import { PRACTICE_APPS, getAppById } from '../config/apps';
import type {
  AppId,
  AppTelemetry,
  HubState,
  ParetoRecommendation,
  StorageLike,
  UnifiedBackupBundle,
  UnifiedDashboardStats,
  UnifiedSession,
} from '../types/hub';
import { HUB_STORAGE_KEY, validateHubState } from './hubStorage';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

function emptyTelemetry(appId: AppId): AppTelemetry {
  const app = getAppById(appId);
  return {
    appId,
    hasData: false,
    totalMinutes: 0,
    totalSessions: 0,
    completedRoutines: 0,
    totalRoutines: app.totalRoutines,
    peakBpm: 0,
    lastPracticedDateKey: null,
    practicedToday: false,
    practiceDateKeys: [],
    recentSessions: [],
  };
}

function latestDateKey(keys: Iterable<string>): string | null {
  let latest: string | null = null;
  for (const key of keys) {
    if (!DATE_KEY_REGEX.test(key)) continue;
    if (!latest || key > latest) {
      latest = key;
    }
  }
  return latest;
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function finalizeTelemetry(
  appId: AppId,
  data: {
    hasData: boolean;
    totalMinutes: number;
    totalSessions: number;
    completedRoutines: number;
    peakBpm: number;
    dateKeys: Set<string>;
    recentSessions: UnifiedSession[];
  },
  todayKey: string
): AppTelemetry {
  const app = getAppById(appId);
  const practiceDateKeys = Array.from(data.dateKeys)
    .filter((k) => DATE_KEY_REGEX.test(k))
    .sort();
  const lastPracticedDateKey = latestDateKey(practiceDateKeys);

  return {
    appId,
    hasData: data.hasData,
    totalMinutes: Math.max(0, Math.round(data.totalMinutes)),
    totalSessions: Math.max(0, Math.round(data.totalSessions)),
    completedRoutines: Math.min(app.totalRoutines, Math.max(0, Math.round(data.completedRoutines))),
    totalRoutines: app.totalRoutines,
    peakBpm: Math.max(0, Math.round(data.peakBpm)),
    lastPracticedDateKey,
    practicedToday: practiceDateKeys.includes(todayKey),
    practiceDateKeys,
    recentSessions: data.recentSessions,
  };
}

export function parseThumbForge(raw: string | null, now = new Date()): AppTelemetry {
  const app = getAppById('thumbforge');
  const todayKey = toLocalDateKey(now);
  const obj = safeParseJson(raw);
  if (!obj) return emptyTelemetry('thumbforge');

  const dateKeys = new Set<string>();
  const recentSessions: UnifiedSession[] = [];
  let completedRoutines = 0;
  let peakBpm = 0;

  if (typeof obj.lastPracticeDate === 'string') {
    const k = toLocalDateKey(obj.lastPracticeDate);
    if (k) dateKeys.add(k);
  }

  if (obj.routines && typeof obj.routines === 'object' && !Array.isArray(obj.routines)) {
    for (const val of Object.values(obj.routines as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      if (isFinitePositive(rec.completedCount) && rec.completedCount > 0) {
        completedRoutines += 1;
      }
      if (isFinitePositive(rec.bestBpm) && rec.bestBpm > peakBpm) {
        peakBpm = rec.bestBpm;
      }
      if (typeof rec.lastPracticedAt === 'string') {
        const k = toLocalDateKey(rec.lastPracticedAt);
        if (k) dateKeys.add(k);
      }
    }
  }

  if (Array.isArray(obj.recentSessions)) {
    for (const item of obj.recentSessions) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      const completedAt = typeof s.completedAt === 'string' ? s.completedAt : '';
      const ts = completedAt ? new Date(completedAt).getTime() : 0;
      const dateKey = completedAt ? toLocalDateKey(completedAt) : '';
      if (dateKey) dateKeys.add(dateKey);

      const bpm = isFinitePositive(s.peakBpm) ? s.peakBpm : 0;
      if (bpm > peakBpm) peakBpm = bpm;

      const durationSec = isFinitePositive(s.durationSeconds) ? s.durationSeconds : 600;
      const code = typeof s.routineCode === 'string' ? s.routineCode : '';
      const title = typeof s.routineTitle === 'string' ? s.routineTitle : 'Routine';
      const label = code ? `${code} · ${title}` : title;

      recentSessions.push({
        id: `thumbforge-${typeof s.id === 'string' ? s.id : `${ts}-${label}`}`,
        appId: 'thumbforge',
        appName: app.name,
        accentHex: app.accentHex,
        label,
        timestampMs: Number.isFinite(ts) ? ts : 0,
        dateKey,
        durationMinutes: Math.max(1, Math.round(durationSec / 60)),
        peakBpm: Math.round(bpm),
      });
    }
  }

  const totalMinutes = isFinitePositive(obj.totalMinutes) ? obj.totalMinutes : 0;
  const totalSessions = isFinitePositive(obj.totalSessions)
    ? obj.totalSessions
    : recentSessions.length;

  return finalizeTelemetry(
    'thumbforge',
    {
      hasData: true,
      totalMinutes,
      totalSessions,
      completedRoutines,
      peakBpm,
      dateKeys,
      recentSessions,
    },
    todayKey
  );
}

export function parseFunkPocket(raw: string | null, now = new Date()): AppTelemetry {
  const app = getAppById('funkpocket');
  const todayKey = toLocalDateKey(now);
  const obj = safeParseJson(raw);
  if (!obj) return emptyTelemetry('funkpocket');

  const dateKeys = new Set<string>();
  const recentSessions: UnifiedSession[] = [];
  let peakBpm = 0;

  if (typeof obj.lastPracticeDate === 'string') {
    const k = toLocalDateKey(obj.lastPracticeDate);
    if (k) dateKeys.add(k);
  }

  if (obj.personalBests && typeof obj.personalBests === 'object' && !Array.isArray(obj.personalBests)) {
    for (const val of Object.values(obj.personalBests as Record<string, unknown>)) {
      if (isFinitePositive(val) && val > peakBpm) {
        peakBpm = val;
      }
    }
  }

  const completedRoutines = Array.isArray(obj.completedRoutineIds)
    ? new Set(obj.completedRoutineIds.filter((x): x is string => typeof x === 'string')).size
    : 0;

  if (Array.isArray(obj.sessions)) {
    for (const item of obj.sessions) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      const rawDate =
        typeof s.dateIso === 'string' && s.dateIso
          ? s.dateIso
          : typeof s.timestamp === 'number'
            ? new Date(s.timestamp)
            : '';
      const dateKey = rawDate ? toLocalDateKey(rawDate) : '';
      if (dateKey) dateKeys.add(dateKey);

      const ts =
        typeof s.timestamp === 'number' && Number.isFinite(s.timestamp)
          ? s.timestamp
          : dateKey
            ? parseDateKeyLocal(dateKey).getTime()
            : 0;

      const bpm = isFinitePositive(s.maxBpm) ? s.maxBpm : 0;
      if (bpm > peakBpm) peakBpm = bpm;

      const durationSec = isFinitePositive(s.durationSec) ? s.durationSec : 0;
      const routineId = typeof s.routineId === 'string' ? s.routineId : 'Funk Routine';

      recentSessions.push({
        id: `funkpocket-${typeof s.id === 'string' ? s.id : `${ts}-${routineId}`}`,
        appId: 'funkpocket',
        appName: app.name,
        accentHex: app.accentHex,
        label: routineId,
        timestampMs: ts,
        dateKey,
        durationMinutes: durationSec > 0 ? Math.max(1, Math.round(durationSec / 60)) : 0,
        peakBpm: Math.round(bpm),
      });
    }
  }

  const totalPracticeSec = isFinitePositive(obj.totalPracticeSec) ? obj.totalPracticeSec : 0;
  const totalMinutes = Math.round(totalPracticeSec / 60);
  const totalSessions = Array.isArray(obj.sessions) ? obj.sessions.length : 0;

  return finalizeTelemetry(
    'funkpocket',
    {
      hasData: true,
      totalMinutes,
      totalSessions,
      completedRoutines,
      peakBpm,
      dateKeys,
      recentSessions,
    },
    todayKey
  );
}

export function parseFlatpickForge(raw: string | null, now = new Date()): AppTelemetry {
  const app = getAppById('flatpickforge');
  const todayKey = toLocalDateKey(now);
  const obj = safeParseJson(raw);
  if (!obj) return emptyTelemetry('flatpickforge');

  const dateKeys = new Set<string>();
  const recentSessions: UnifiedSession[] = [];
  const routineIds = new Set<string>();
  let totalSec = 0;
  let peakBpm = 0;

  if (obj.personalBests && typeof obj.personalBests === 'object' && !Array.isArray(obj.personalBests)) {
    for (const [routineId, val] of Object.entries(obj.personalBests as Record<string, unknown>)) {
      routineIds.add(routineId);
      if (isFinitePositive(val) && val > peakBpm) {
        peakBpm = val;
      }
    }
  }

  if (Array.isArray(obj.sessions)) {
    for (const item of obj.sessions) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      const routineId = typeof s.routineId === 'string' ? s.routineId : 'Flatpick Routine';
      routineIds.add(routineId);

      const durationSec = isFinitePositive(s.durationSeconds) ? s.durationSeconds : 0;
      totalSec += durationSec;

      const bpm = isFinitePositive(s.peakBpm) ? s.peakBpm : 0;
      if (bpm > peakBpm) peakBpm = bpm;

      const completedAt = typeof s.completedAt === 'string' ? s.completedAt : '';
      const ts = completedAt ? new Date(completedAt).getTime() : 0;
      const dateKey = completedAt ? toLocalDateKey(completedAt) : '';
      if (dateKey) dateKeys.add(dateKey);

      recentSessions.push({
        id: `flatpickforge-${typeof s.id === 'string' ? s.id : `${ts}-${routineId}`}`,
        appId: 'flatpickforge',
        appName: app.name,
        accentHex: app.accentHex,
        label: routineId,
        timestampMs: Number.isFinite(ts) ? ts : 0,
        dateKey,
        durationMinutes: durationSec > 0 ? Math.max(1, Math.round(durationSec / 60)) : 0,
        peakBpm: Math.round(bpm),
        rating: typeof s.rating === 'string' ? s.rating : undefined,
      });
    }
  }

  const totalSessions = Array.isArray(obj.sessions) ? obj.sessions.length : 0;

  return finalizeTelemetry(
    'flatpickforge',
    {
      hasData: true,
      totalMinutes: Math.round(totalSec / 60),
      totalSessions,
      completedRoutines: routineIds.size,
      peakBpm,
      dateKeys,
      recentSessions,
    },
    todayKey
  );
}

export function parsePentatonicTarget(raw: string | null, now = new Date()): AppTelemetry {
  const app = getAppById('pentatonictarget');
  const todayKey = toLocalDateKey(now);
  const obj = safeParseJson(raw);
  if (!obj) return emptyTelemetry('pentatonictarget');

  const dateKeys = new Set<string>();
  const recentSessions: UnifiedSession[] = [];
  let completedRoutines = 0;
  let peakBpm = 0;

  if (typeof obj.lastPracticeDate === 'string') {
    const k = toLocalDateKey(obj.lastPracticeDate);
    if (k) dateKeys.add(k);
  }

  if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
    for (const [routineId, val] of Object.entries(obj.records as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      const count = isFinitePositive(rec.completedCount) ? rec.completedCount : 0;
      if (count > 0) {
        completedRoutines += 1;
      }
      const bpm = isFinitePositive(rec.bestBpm) ? rec.bestBpm : 0;
      if (bpm > peakBpm) peakBpm = bpm;

      const lastIso = typeof rec.lastPracticedIso === 'string' ? rec.lastPracticedIso : '';
      const dateKey = lastIso ? toLocalDateKey(lastIso) : '';
      if (dateKey && count > 0) dateKeys.add(dateKey);

      if (count > 0 && lastIso) {
        const ts = new Date(lastIso).getTime();
        const totalRecMins = isFinitePositive(rec.totalMinutes) ? rec.totalMinutes : 10;
        recentSessions.push({
          id: `pentatonictarget-${routineId}-${ts}`,
          appId: 'pentatonictarget',
          appName: app.name,
          accentHex: app.accentHex,
          label: `${routineId} (${count}×)`,
          timestampMs: Number.isFinite(ts) ? ts : 0,
          dateKey,
          durationMinutes: Math.max(1, Math.round(totalRecMins / Math.max(1, count))),
          peakBpm: Math.round(bpm),
        });
      }
    }
  }

  const totalMinutes = isFinitePositive(obj.totalMinutes) ? obj.totalMinutes : 0;
  const totalSessions = isFinitePositive(obj.totalSessions)
    ? obj.totalSessions
    : recentSessions.length;

  return finalizeTelemetry(
    'pentatonictarget',
    {
      hasData: true,
      totalMinutes,
      totalSessions,
      completedRoutines,
      peakBpm,
      dateKeys,
      recentSessions,
    },
    todayKey
  );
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
  let bestReason = 'Start with a focused 10-minute session to anchor today’s guitar practice.';

  for (const t of telemetries) {
    const app = getAppById(t.appId);
    const completionRatio = t.totalRoutines > 0 ? t.completedRoutines / t.totalRoutines : 0;

    let score = 0;
    // Strongly prioritize unstarted studios
    if (t.totalSessions === 0) {
      score += 120;
    }
    // Favor lowest completion ratio
    score += (1 - completionRatio) * 50;

    // Favor stalest last-practiced date
    if (!t.lastPracticedDateKey) {
      score += 35;
    } else {
      const daysAgo = Math.max(0, diffCalendarDays(t.lastPracticedDateKey, todayKey));
      score += Math.min(40, daysAgo * 6);
    }

    // Penalize studios already hit today when others are still untouched today
    if (t.practicedToday && hasAnyUnpracticedToday) {
      score -= 60;
    }

    if (score > bestScore) {
      bestScore = score;
      best = t;

      if (t.totalSessions === 0) {
        bestReason = `You haven't logged a session in ${app.name} yet — a 10-minute ${app.discipline.toLowerCase()} block unlocks balanced growth.`;
      } else if (t.lastPracticedDateKey) {
        const daysAgo = Math.max(0, diffCalendarDays(t.lastPracticedDateKey, todayKey));
        if (daysAgo >= 2) {
          bestReason = `${app.discipline} hasn't been hit in ${daysAgo} days (${t.completedRoutines}/${t.totalRoutines} routines completed).`;
        } else {
          bestReason = `Lowest mastery gap right now: ${app.name} is at ${Math.round(completionRatio * 100)}% (${t.completedRoutines}/${t.totalRoutines} routines).`;
        }
      } else {
        bestReason = `${app.name} offers the highest leverage next 10-minute block (${t.completedRoutines}/${t.totalRoutines} routines).`;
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
  const apps: AppTelemetry[] = [
    parseThumbForge(storage.getItem(getAppById('thumbforge').storageKey), now),
    parseFunkPocket(storage.getItem(getAppById('funkpocket').storageKey), now),
    parseFlatpickForge(storage.getItem(getAppById('flatpickforge').storageKey), now),
    parsePentatonicTarget(storage.getItem(getAppById('pentatonictarget').storageKey), now),
  ];

  const allDateKeys = new Set<string>();
  const allSessions: UnifiedSession[] = [];
  let totalMinutes = 0;
  let totalSessions = 0;
  let completedRoutines = 0;
  let totalRoutines = 0;
  const practicedTodayIds: AppId[] = [];

  for (const t of apps) {
    totalMinutes += t.totalMinutes;
    totalSessions += t.totalSessions;
    completedRoutines += t.completedRoutines;
    totalRoutines += t.totalRoutines;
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
    completedRoutines,
    totalRoutines,
    recentSessions: allSessions.slice(0, 40),
    recommendation: recommendNextApp(apps, now),
    practicedTodayIds,
  };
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
  jsonText: string
): { restoredApps: AppId[]; restoredHub: HubState | null } {
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup file: expected a JSON object.');
  }
  const bundle = parsed as Record<string, unknown>;
  if (bundle.bundleType !== 'guitar-practice-hub-backup' || bundle.version !== 1) {
    throw new Error('Unrecognized backup format (expected Guitar Practice Hub v1 backup).');
  }

  const restoredApps: AppId[] = [];
  if (bundle.apps && typeof bundle.apps === 'object' && !Array.isArray(bundle.apps)) {
    const appsObj = bundle.apps as Record<string, unknown>;
    for (const app of PRACTICE_APPS) {
      if (appsObj[app.id] && typeof appsObj[app.id] === 'object') {
        storage.setItem(app.storageKey, JSON.stringify(appsObj[app.id]));
        restoredApps.push(app.id);
      }
    }
  }

  let restoredHub: HubState | null = null;
  if (bundle.hubState && typeof bundle.hubState === 'object') {
    restoredHub = validateHubState(bundle.hubState);
    storage.setItem(HUB_STORAGE_KEY, JSON.stringify(restoredHub));
  }

  return { restoredApps, restoredHub };
}
