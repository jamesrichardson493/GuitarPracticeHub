import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  PartyPopper,
  Plus,
  Trash2,
} from 'lucide-react';
import { PRACTICE_APPS, getAppById } from '../config/apps';
import type { AppId, UnifiedDashboardStats } from '../types/hub';
import { STACK_PRESETS } from '../utils/hubStorage';
import { AppIcon } from './AppIcon';

interface DailyStackViewProps {
  dailyStack: AppId[];
  manualCheckedIds: AppId[];
  stats: UnifiedDashboardStats;
  stackCompletedBanner: boolean;
  onDismissBanner: () => void;
  onSetStack: (stack: AppId[]) => void;
  onToggleManualCheck: (appId: AppId) => void;
  onStartStack: (startAppId: AppId) => void;
}

export function DailyStackView({
  dailyStack,
  manualCheckedIds,
  stats,
  stackCompletedBanner,
  onDismissBanner,
  onSetStack,
  onToggleManualCheck,
  onStartStack,
}: DailyStackViewProps) {
  const autoPracticedSet = new Set(stats.practicedTodayIds);
  const manualSet = new Set(manualCheckedIds);

  const isCompletedToday = (appId: AppId) =>
    autoPracticedSet.has(appId) || manualSet.has(appId);

  const completedCount = dailyStack.filter(isCompletedToday).length;
  const totalMinutes = dailyStack.length * 10;
  const completedMinutes = completedCount * 10;
  const pct = dailyStack.length > 0 ? Math.round((completedCount / dailyStack.length) * 100) : 0;

  const firstIncomplete = dailyStack.find((id) => !isCompletedToday(id)) ?? dailyStack[0];
  const omittedApps = PRACTICE_APPS.filter((app) => !dailyStack.includes(app.id));

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= dailyStack.length) return;
    const next = [...dailyStack];
    [next[index], next[target]] = [next[target], next[index]];
    onSetStack(next);
  };

  const removeItem = (appId: AppId) => {
    if (dailyStack.length <= 1) return;
    onSetStack(dailyStack.filter((id) => id !== appId));
  };

  const addItem = (appId: AppId) => {
    if (dailyStack.includes(appId)) return;
    onSetStack([...dailyStack, appId]);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6">
      {stackCompletedBanner && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-100">
          <div className="flex items-center gap-3">
            <PartyPopper className="h-5 w-5 text-emerald-400" />
            <div>
              <p className="text-sm font-semibold">Daily Practice Stack complete!</p>
              <p className="text-xs text-emerald-200/80">
                Solid work knocking out all {dailyStack.length} blocks today ({totalMinutes} min).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissBanner}
            className="rounded-lg border border-emerald-400/30 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header & Progress */}
      <section className="rounded-2xl border border-stone-800/90 bg-stone-950/75 p-6 shadow-lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-stone-100">
              Daily Practice Stack
            </h2>
            <p className="mt-1 text-sm text-stone-400">
              Chain 10-minute studio blocks into one seamless session. Progress auto-checks when
              you finish a routine on the same origin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartStack(firstIncomplete)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-stone-950 shadow-lg shadow-amber-950/30 transition hover:bg-amber-300"
          >
            {completedCount > 0 && completedCount < dailyStack.length
              ? 'Continue Stack'
              : completedCount === dailyStack.length
                ? 'Run Stack Again'
                : 'Start Stack'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Presets */}
        <div className="mt-5 flex flex-wrap gap-2">
          {STACK_PRESETS.map((preset) => {
            const isActive =
              preset.apps.length === dailyStack.length &&
              preset.apps.every((id, i) => dailyStack[i] === id);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSetStack(preset.apps)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-stone-800 bg-stone-900/70 text-stone-300 hover:border-stone-700 hover:text-stone-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Progress Bar */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono uppercase tracking-wider text-stone-400">
              Today&apos;s Completion
            </span>
            <span className="tabular-nums font-mono text-stone-200">
              {completedCount} / {dailyStack.length} blocks · {completedMinutes} / {totalMinutes} min
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-900">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-sky-400 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Ordered Block List */}
      <section className="space-y-3">
        {dailyStack.map((appId, index) => {
          const app = getAppById(appId);
          const autoDone = autoPracticedSet.has(appId);
          const done = isCompletedToday(appId);

          return (
            <div
              key={appId}
              className="flex flex-col gap-3 rounded-2xl border border-stone-800/90 bg-stone-950/75 p-4 transition hover:border-stone-700 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onToggleManualCheck(appId)}
                  className="shrink-0 text-stone-400 transition hover:text-emerald-300"
                  title={
                    autoDone
                      ? 'Auto-completed from today’s logged session'
                      : done
                        ? 'Mark incomplete'
                        : 'Mark completed today'
                  }
                >
                  {done ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <Circle className="h-6 w-6 text-stone-600" />
                  )}
                </button>

                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    borderColor: `${app.accentHex}44`,
                    backgroundColor: `${app.accentHex}18`,
                    color: app.accentHex,
                  }}
                >
                  <AppIcon appId={app.id} className="h-5 w-5" />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-stone-500">Block {index + 1}</span>
                    <h3 className="font-semibold text-stone-100">{app.name}</h3>
                    <span className="rounded-md border border-stone-800 bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
                      10:00
                    </span>
                    {autoDone && (
                      <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        Logged Today
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-400">{app.discipline}</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => moveItem(index, -1)}
                  disabled={index === 0}
                  className="rounded-lg border border-stone-800 bg-stone-900 p-1.5 text-stone-300 transition hover:border-stone-700 disabled:cursor-not-allowed disabled:opacity-35"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(index, 1)}
                  disabled={index === dailyStack.length - 1}
                  className="rounded-lg border border-stone-800 bg-stone-900 p-1.5 text-stone-300 transition hover:border-stone-700 disabled:cursor-not-allowed disabled:opacity-35"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(appId)}
                  disabled={dailyStack.length <= 1}
                  className="rounded-lg border border-stone-800 bg-stone-900 p-1.5 text-stone-400 transition hover:border-red-500/40 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
                  title="Remove from stack"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartStack(appId)}
                  className="ml-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-stone-950 transition hover:brightness-110"
                  style={{ backgroundColor: app.accentHex }}
                >
                  Launch
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Add omitted studios */}
      {omittedApps.length > 0 && (
        <section className="rounded-2xl border border-dashed border-stone-800 bg-stone-950/40 p-4">
          <p className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-stone-400">
            Add Studio to Stack
          </p>
          <div className="flex flex-wrap gap-2">
            {omittedApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => addItem(app.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-800 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-stone-600 hover:bg-stone-800"
              >
                <Plus className="h-3.5 w-3.5" style={{ color: app.accentHex }} />
                {app.name} ({app.discipline})
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
