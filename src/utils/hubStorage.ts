import type { AppId, HubState, LaunchMode, StorageLike } from '../types/hub';

export const HUB_STORAGE_KEY = 'guitar-practice-hub-v1';

export const VALID_APP_IDS: AppId[] = [
  'thumbforge',
  'funkpocket',
  'flatpickforge',
  'pentatonictarget',
];

export const STACK_PRESETS: Array<{ id: string; label: string; minutes: number; apps: AppId[] }> = [
  {
    id: 'quick-20',
    label: '20-Min Quick Hit',
    minutes: 20,
    apps: ['thumbforge', 'funkpocket'],
  },
  {
    id: 'balanced-30',
    label: '30-Min Balanced',
    minutes: 30,
    apps: ['thumbforge', 'flatpickforge', 'pentatonictarget'],
  },
  {
    id: 'full-40',
    label: '40-Min Full Suite',
    minutes: 40,
    apps: ['thumbforge', 'funkpocket', 'flatpickforge', 'pentatonictarget'],
  },
];

function getTodayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultHubState(now = new Date()): HubState {
  return {
    version: 1,
    launchMode: 'auto',
    dailyStack: ['thumbforge', 'funkpocket', 'flatpickforge', 'pentatonictarget'],
    manualCheckedToday: {
      dateKey: getTodayKey(now),
      appIds: [],
    },
  };
}

function isValidLaunchMode(value: unknown): value is LaunchMode {
  return value === 'auto' || value === 'github-pages' || value === 'local-dev';
}

function isValidAppId(value: unknown): value is AppId {
  return typeof value === 'string' && VALID_APP_IDS.includes(value as AppId);
}

export function validateHubState(raw: unknown, now = new Date()): HubState {
  const fallback = createDefaultHubState(now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  const obj = raw as Record<string, unknown>;
  const launchMode: LaunchMode = isValidLaunchMode(obj.launchMode)
    ? obj.launchMode
    : fallback.launchMode;

  const dailyStack: AppId[] = Array.isArray(obj.dailyStack)
    ? Array.from(new Set(obj.dailyStack.filter(isValidAppId)))
    : fallback.dailyStack;

  const todayKey = getTodayKey(now);
  let manualCheckedToday = fallback.manualCheckedToday;
  if (obj.manualCheckedToday && typeof obj.manualCheckedToday === 'object') {
    const mc = obj.manualCheckedToday as Record<string, unknown>;
    if (mc.dateKey === todayKey && Array.isArray(mc.appIds)) {
      manualCheckedToday = {
        dateKey: todayKey,
        appIds: Array.from(new Set(mc.appIds.filter(isValidAppId))),
      };
    }
  }

  return {
    version: 1,
    launchMode,
    dailyStack: dailyStack.length > 0 ? dailyStack : fallback.dailyStack,
    manualCheckedToday,
  };
}

export function loadHubState(storage: StorageLike, now = new Date()): HubState {
  try {
    const raw = storage.getItem(HUB_STORAGE_KEY);
    if (!raw) return createDefaultHubState(now);
    const parsed: unknown = JSON.parse(raw);
    return validateHubState(parsed, now);
  } catch {
    return createDefaultHubState(now);
  }
}

export function saveHubState(storage: StorageLike, state: HubState): void {
  try {
    storage.setItem(HUB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function toggleManualCheckedToday(
  state: HubState,
  appId: AppId,
  forceChecked?: boolean,
  now = new Date()
): HubState {
  const todayKey = getTodayKey(now);
  const currentIds =
    state.manualCheckedToday.dateKey === todayKey ? state.manualCheckedToday.appIds : [];
  const exists = currentIds.includes(appId);
  const shouldCheck = forceChecked !== undefined ? forceChecked : !exists;

  const nextIds = shouldCheck
    ? Array.from(new Set([...currentIds, appId]))
    : currentIds.filter((id) => id !== appId);

  return {
    ...state,
    manualCheckedToday: {
      dateKey: todayKey,
      appIds: nextIds,
    },
  };
}

export function getEffectiveManualCheckedIds(state: HubState, now = new Date()): AppId[] {
  const todayKey = getTodayKey(now);
  return state.manualCheckedToday.dateKey === todayKey ? state.manualCheckedToday.appIds : [];
}
