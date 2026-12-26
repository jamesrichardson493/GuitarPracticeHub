import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Info,
  Layers,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { PRACTICE_APPS, getAppById, resolveAppUrl } from '../config/apps';
import type { AppId, LaunchMode, UnifiedDashboardStats } from '../types/hub';
import { AppIcon } from './AppIcon';

interface DashboardViewProps {
  stats: UnifiedDashboardStats;
  launchMode: LaunchMode;
  hostname: string;
  isSameOrigin: boolean;
  onLaunchApp: (appId: AppId) => void;
  onOpenDailyStack: () => void;
}

function formatDuration(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

function formatLastPracticed(dateKey: string | null): string {
  if (!dateKey) return 'Not yet';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - dt.getTime()) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DashboardView({
  stats,
  launchMode,
  hostname,
  isSameOrigin,
  onLaunchApp,
  onOpenDailyStack,
}: DashboardViewProps) {
  const recommendedApp = getAppById(stats.recommendation.appId);
  const masteryPct =
    stats.totalRoutines > 0
      ? Math.round((stats.completedRoutines / stats.totalRoutines) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      {!isSameOrigin && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            You are in <strong>Local Dev Ports</strong> mode, so each studio runs on its own
            localhost port. Switch to <strong>Auto (Same-Origin)</strong> or{' '}
            <strong>GitHub Pages</strong> for automatic cross-app progress aggregation.
          </p>
        </div>
      )}

      {/* Hero Telemetry Bar */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-800/80 bg-stone-950/70 p-4 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-stone-400">
            <span>Total Time</span>
            <Clock className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-stone-100 sm:text-3xl">
            {formatDuration(stats.totalMinutes)}
          </p>
          <p className="mt-1 text-xs text-stone-500">Across all 4 studios</p>
        </div>

        <div className="rounded-2xl border border-stone-800/80 bg-stone-950/70 p-4 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-stone-400">
            <span>Combined Sessions</span>
            <Target className="h-4 w-4 text-orange-400" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-stone-100 sm:text-3xl">
            {stats.totalSessions}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {stats.practicedTodayIds.length}/4 studios hit today
          </p>
        </div>

        <div className="rounded-2xl border border-stone-800/80 bg-stone-950/70 p-4 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-stone-400">
            <span>Unified Streak</span>
            <Flame
              className={`h-4 w-4 ${
                stats.unifiedStreakDays > 0 ? 'text-amber-400' : 'text-stone-600'
              }`}
            />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-stone-100 sm:text-3xl">
            {stats.unifiedStreakDays}
            <span className="ml-1 text-base font-medium text-stone-400">
              {stats.unifiedStreakDays === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-xs text-stone-500">Any studio keeps it alive</p>
        </div>

        <div className="rounded-2xl border border-stone-800/80 bg-stone-950/70 p-4 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-stone-400">
            <span>Suite Mastery</span>
            <Trophy className="h-4 w-4 text-sky-400" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-stone-100 sm:text-3xl">
            {stats.completedRoutines}
            <span className="text-base font-medium text-stone-500"> / {stats.totalRoutines}</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-sky-400 transition-all duration-500"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Smart Pareto Next-Session Banner */}
      <section
        className="relative overflow-hidden rounded-2xl border bg-gradient-to-r from-stone-950/95 via-stone-900/90 to-stone-950/95 p-5 shadow-xl sm:p-6"
        style={{
          borderColor: `${recommendedApp.accentHex}4d`,
          boxShadow: `0 18px 40px -28px ${recommendedApp.accentHex}80`,
        }}
      >
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: recommendedApp.accentHex }}
        />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-700/70 bg-stone-900/90 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300">
              <Sparkles className="h-3 w-3" />
              Pareto Next 10-Min Session
            </div>
            <h2 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-stone-100">
              Next up: {recommendedApp.name}
              <span className="ml-2 font-[var(--font-sans)] text-sm font-medium text-stone-400">
                · {recommendedApp.discipline}
              </span>
            </h2>
            <p className="text-sm leading-relaxed text-stone-300">{stats.recommendation.reason}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onLaunchApp(recommendedApp.id)}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-stone-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
              style={{ backgroundColor: recommendedApp.accentHex }}
            >
              Launch Recommended Studio
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenDailyStack}
              className="inline-flex items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-900/80 px-4 py-2.5 text-sm font-medium text-stone-200 transition hover:border-stone-600 hover:bg-stone-800"
            >
              <Layers className="h-4 w-4 text-amber-300" />
              Open Daily Stack
            </button>
          </div>
        </div>
      </section>

      {/* 2x2 Practice Studios Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-xs uppercase tracking-[0.16em] text-stone-400">
            Practice Studios
          </h3>
          <span className="font-mono text-xs text-stone-500">
            Click any studio to launch inside the hub
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {PRACTICE_APPS.map((app) => {
            const telemetry = stats.apps.find((a) => a.appId === app.id)!;
            const completionPct =
              app.totalRoutines > 0
                ? Math.round((telemetry.completedRoutines / app.totalRoutines) * 100)
                : 0;
            const resolvedUrl = resolveAppUrl(app, launchMode, hostname);

            return (
              <article
                key={app.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-stone-800/90 bg-stone-950/75 p-5 shadow-lg transition duration-200 hover:-translate-y-0.5 hover:border-stone-700"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-80"
                  style={{
                    background: `linear-gradient(90deg, ${app.accentHex}, ${app.secondaryHex})`,
                  }}
                />

                <div>
                  {/* Header Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-xl border"
                        style={{
                          borderColor: `${app.accentHex}44`,
                          backgroundColor: `${app.accentHex}18`,
                          color: app.accentHex,
                        }}
                      >
                        <AppIcon appId={app.id} className="h-5 w-5" />
                      </div>
                      <div>
                        <span
                          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]"
                          style={{ color: app.accentHex }}
                        >
                          {app.discipline}
                        </span>
                        <h4 className="font-[var(--font-display)] text-xl font-bold leading-tight text-stone-100">
                          {app.name}
                        </h4>
                      </div>
                    </div>

                    {telemetry.practicedToday && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Today
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-stone-300">{app.tagline}</p>

                  {/* Pillars */}
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {app.pillars.map((pillar) => (
                      <span
                        key={pillar}
                        className="rounded-md border border-stone-800 bg-stone-900/80 px-2 py-0.5 text-[11px] font-medium text-stone-300"
                      >
                        {pillar}
                      </span>
                    ))}
                  </div>

                  <p className="mt-3 font-mono text-[11px] text-stone-400">{app.highlights}</p>

                  {/* Progress Bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-400">Routine Mastery</span>
                      <span className="tabular-nums font-mono text-stone-200">
                        {telemetry.completedRoutines}/{app.totalRoutines} ({completionPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-stone-900">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${completionPct}%`,
                          backgroundColor: app.accentHex,
                        }}
                      />
                    </div>
                  </div>

                  {/* Telemetry Cells */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-stone-800/75 bg-stone-900/50 px-3 py-2">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                        Sessions / Time
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-stone-100">
                        {telemetry.totalSessions} · {formatDuration(telemetry.totalMinutes)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-stone-800/75 bg-stone-900/50 px-3 py-2">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                        Peak BPM
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-stone-100">
                        {telemetry.peakBpm > 0 ? `${telemetry.peakBpm} BPM` : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-stone-800/75 bg-stone-900/50 px-3 py-2">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                        Last Practiced
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-stone-100">
                        {formatLastPracticed(telemetry.lastPracticedDateKey)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onLaunchApp(app.id)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-stone-950 transition hover:brightness-110 active:scale-[0.98]"
                    style={{ backgroundColor: app.accentHex }}
                  >
                    Open in Hub
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href={resolvedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3.5 py-2.5 text-sm font-medium text-stone-200 transition hover:border-stone-600 hover:bg-stone-800"
                  >
                    New Tab
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
