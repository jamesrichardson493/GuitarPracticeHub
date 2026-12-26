import { useCallback, useEffect, useState } from 'react';
import { isSameOriginLaunch } from './config/apps';
import type { AppId, HubState, HubView, LaunchMode, UnifiedDashboardStats } from './types/hub';
import { aggregateAllProgress } from './utils/aggregator';
import {
  getEffectiveManualCheckedIds,
  loadHubState,
  saveHubState,
  toggleManualCheckedToday,
} from './utils/hubStorage';
import { ActivityBackupView } from './components/ActivityBackupView';
import { DailyStackView } from './components/DailyStackView';
import { DashboardView } from './components/DashboardView';
import { StudioEmbedView } from './components/StudioEmbedView';
import { TopBar } from './components/TopBar';

export function App() {
  const [view, setView] = useState<HubView>('dashboard');
  const [activeAppId, setActiveAppId] = useState<AppId>('thumbforge');
  const [stackMode, setStackMode] = useState(false);
  const [stackCompletedBanner, setStackCompletedBanner] = useState(false);
  const [hubState, setHubState] = useState<HubState>(() => loadHubState(window.localStorage));
  const [stats, setStats] = useState<UnifiedDashboardStats>(() =>
    aggregateAllProgress(window.localStorage)
  );

  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const sameOrigin = isSameOriginLaunch(hubState.launchMode, hostname);

  const refreshStats = useCallback(() => {
    setStats(aggregateAllProgress(window.localStorage));
  }, []);

  useEffect(() => {
    const handleStorage = () => refreshStats();
    const handleFocus = () => refreshStats();
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refreshStats]);

  const persistHubState = useCallback((updater: (prev: HubState) => HubState) => {
    setHubState((prev) => {
      const next = updater(prev);
      saveHubState(window.localStorage, next);
      return next;
    });
  }, []);

  const handleChangeLaunchMode = useCallback(
    (mode: LaunchMode) => {
      persistHubState((prev) => ({ ...prev, launchMode: mode }));
    },
    [persistHubState]
  );

  const handleLaunchApp = useCallback((appId: AppId) => {
    setActiveAppId(appId);
    setStackMode(false);
    setView('studio');
  }, []);

  const handleStartStack = useCallback((startAppId: AppId) => {
    setStackCompletedBanner(false);
    setActiveAppId(startAppId);
    setStackMode(true);
    setView('studio');
  }, []);

  const handleSwitchApp = useCallback(
    (appId: AppId) => {
      refreshStats();
      setActiveAppId(appId);
    },
    [refreshStats]
  );

  const handleExitToHub = useCallback(() => {
    refreshStats();
    setStackMode(false);
    setView('dashboard');
  }, [refreshStats]);

  const handleCompleteStackStep = useCallback(
    (appId: AppId) => {
      refreshStats();
      persistHubState((prev) => toggleManualCheckedToday(prev, appId, true));
      const idx = hubState.dailyStack.indexOf(appId);
      if (idx >= 0 && idx < hubState.dailyStack.length - 1) {
        setActiveAppId(hubState.dailyStack[idx + 1]);
      } else {
        setStackMode(false);
        setStackCompletedBanner(true);
        setView('stack');
      }
    },
    [hubState.dailyStack, persistHubState, refreshStats]
  );

  const handleSetStack = useCallback(
    (stack: AppId[]) => {
      persistHubState((prev) => ({ ...prev, dailyStack: stack }));
    },
    [persistHubState]
  );

  const handleToggleManualCheck = useCallback(
    (appId: AppId) => {
      persistHubState((prev) => toggleManualCheckedToday(prev, appId));
    },
    [persistHubState]
  );

  const handleAfterImport = useCallback(
    (restoredHub: HubState | null) => {
      if (restoredHub) {
        setHubState(restoredHub);
      }
      refreshStats();
    },
    [refreshStats]
  );

  if (view === 'studio') {
    return (
      <StudioEmbedView
        activeAppId={activeAppId}
        launchMode={hubState.launchMode}
        hostname={hostname}
        stackMode={stackMode}
        dailyStack={hubState.dailyStack}
        onSwitchApp={handleSwitchApp}
        onExitToHub={handleExitToHub}
        onCompleteStackStep={handleCompleteStackStep}
      />
    );
  }

  return (
    <div className="min-h-screen">
      <TopBar
        activeView={view}
        onSelectView={(nextView) => {
          refreshStats();
          setView(nextView);
        }}
        launchMode={hubState.launchMode}
        onChangeLaunchMode={handleChangeLaunchMode}
        onSync={refreshStats}
        isSameOrigin={sameOrigin}
      />

      <main className="pb-12">
        {view === 'dashboard' && (
          <DashboardView
            stats={stats}
            launchMode={hubState.launchMode}
            hostname={hostname}
            isSameOrigin={sameOrigin}
            onLaunchApp={handleLaunchApp}
            onOpenDailyStack={() => {
              refreshStats();
              setView('stack');
            }}
          />
        )}

        {view === 'stack' && (
          <DailyStackView
            dailyStack={hubState.dailyStack}
            manualCheckedIds={getEffectiveManualCheckedIds(hubState)}
            stats={stats}
            stackCompletedBanner={stackCompletedBanner}
            onDismissBanner={() => setStackCompletedBanner(false)}
            onSetStack={handleSetStack}
            onToggleManualCheck={handleToggleManualCheck}
            onStartStack={handleStartStack}
          />
        )}

        {view === 'activity' && (
          <ActivityBackupView
            stats={stats}
            hubState={hubState}
            onAfterImport={handleAfterImport}
          />
        )}
      </main>
    </div>
  );
}
