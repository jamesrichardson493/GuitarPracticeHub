export type AppId =
  | 'thumbforge'
  | 'funkpocket'
  | 'flatpickforge'
  | 'pentatonictarget';

export type LaunchMode = 'auto' | 'github-pages' | 'local-dev';

export type HubView = 'dashboard' | 'stack' | 'activity' | 'studio';

export type ImportMode = 'merge' | 'replace';

export interface PracticeAppConfig {
  id: AppId;
  name: string;
  discipline: string;
  tagline: string;
  storageKey: string;
  totalModules: number;
  totalLessons: number;
  pillars: string[];
  highlights: string;
  localMountPath: string;
  localDevUrl: string;
  liveUrl: string;
  repoUrl: string;
  accentHex: string;
  secondaryHex: string;
}

export interface UnifiedSession {
  id: string;
  appId: AppId;
  appName: string;
  accentHex: string;
  label: string;
  timestampMs: number;
  dateKey: string;
  durationMinutes: number;
  peakBpm: number;
  completedFull?: boolean;
  rating?: string;
}

export interface AppTelemetry {
  appId: AppId;
  hasData: boolean;
  totalMinutes: number;
  totalSessions: number;
  completedLessons: number;
  totalLessons: number;
  favoriteLessons: number;
  streakDays: number;
  peakBpm: number;
  lastPracticedDateKey: string | null;
  practicedToday: boolean;
  practiceDateKeys: string[];
  recentSessions: UnifiedSession[];
}

export interface ParetoRecommendation {
  appId: AppId;
  reason: string;
}

export interface UnifiedDashboardStats {
  apps: AppTelemetry[];
  totalMinutes: number;
  totalSessions: number;
  unifiedStreakDays: number;
  completedLessons: number;
  totalLessons: number;
  recentSessions: UnifiedSession[];
  recommendation: ParetoRecommendation;
  practicedTodayIds: AppId[];
}

export interface ManualCheckState {
  dateKey: string;
  appIds: AppId[];
}

export interface HubState {
  version: 1;
  launchMode: LaunchMode;
  dailyStack: AppId[];
  manualCheckedToday: ManualCheckState;
}

export interface UnifiedBackupBundle {
  bundleType: 'guitar-practice-hub-backup';
  version: 1;
  exportedAt: string;
  apps: Partial<Record<AppId, unknown>>;
  hubState?: HubState;
}

export interface StudioImportDelta {
  appId: AppId;
  addedCompleted: number;
  addedSessions: number;
  improvedBests: number;
  totalCompleted: number;
  mode: ImportMode;
}

export interface ImportBackupResult {
  sourceKind: 'unified-hub' | 'single-studio';
  deltas: StudioImportDelta[];
  restoredHub: HubState | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
