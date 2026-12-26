export type AppId =
  | 'thumbforge'
  | 'funkpocket'
  | 'flatpickforge'
  | 'pentatonictarget';

export type LaunchMode = 'auto' | 'github-pages' | 'local-dev';

export type HubView = 'dashboard' | 'stack' | 'activity' | 'studio';

export interface PracticeAppConfig {
  id: AppId;
  name: string;
  discipline: string;
  tagline: string;
  storageKey: string;
  totalRoutines: number;
  totalExercises: number;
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
  rating?: string;
}

export interface AppTelemetry {
  appId: AppId;
  hasData: boolean;
  totalMinutes: number;
  totalSessions: number;
  completedRoutines: number;
  totalRoutines: number;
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
  completedRoutines: number;
  totalRoutines: number;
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

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
