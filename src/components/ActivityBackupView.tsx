import { CheckCircle2, Clock, Database, Download, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { PRACTICE_APPS, getAppById } from '../config/apps';
import type { HubState, ImportMode, StudioImportDelta, UnifiedDashboardStats } from '../types/hub';
import { exportUnifiedBackup, importUnifiedBackup, toLocalDateKey } from '../utils/aggregator';

interface ActivityBackupViewProps {
  stats: UnifiedDashboardStats;
  hubState: HubState;
  onAfterImport: (restoredHub: HubState | null) => void;
}

function formatSessionDate(timestampMs: number, dateKey: string): string {
  if (timestampMs > 0) {
    const dt = new Date(timestampMs);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  }
  if (dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  }
  return '—';
}

export function ActivityBackupView({
  stats,
  hubState,
  onAfterImport,
}: ActivityBackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
    deltas?: StudioImportDelta[];
  } | null>(null);

  const handleExport = () => {
    const json = exportUnifiedBackup(window.localStorage, hubState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guitar-practice-hub-backup-${toLocalDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage({
      kind: 'success',
      text: 'Unified backup exported (all detected studio data + hub settings).',
    });
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importUnifiedBackup(window.localStorage, text, importMode);
      onAfterImport(result.restoredHub);
      const label =
        result.sourceKind === 'unified-hub' ? 'Unified Hub backup' : 'Single-studio backup';
      const verb = importMode === 'merge' ? 'Merged' : 'Replaced from';
      setStatusMessage({
        kind: 'success',
        text:
          result.deltas.length > 0
            ? `${verb} ${label} (${result.deltas.length} ${result.deltas.length === 1 ? 'studio' : 'studios'} updated).`
            : `${verb} ${label} (hub settings updated).`,
        deltas: result.deltas,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const totalMinsForBar = Math.max(
    1,
    stats.apps.reduce((sum, a) => sum + a.totalMinutes, 0)
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6">
      {/* Discipline Balance */}
      <section className="rounded-2xl border border-stone-800/90 bg-stone-950/75 p-6 shadow-lg">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-stone-100">
              Discipline Balance
            </h2>
            <p className="mt-1 text-sm text-stone-400">
              Distribution of logged practice time across your four guitar studios.
            </p>
          </div>
          <span className="tabular-nums font-mono text-sm text-stone-300">
            {stats.totalMinutes} min total
          </span>
        </div>

        <div className="mt-5 flex h-4 w-full overflow-hidden rounded-full bg-stone-900">
          {stats.totalMinutes === 0 ? (
            <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-stone-500">
              No logged minutes yet
            </div>
          ) : (
            PRACTICE_APPS.map((app) => {
              const t = stats.apps.find((a) => a.appId === app.id)!;
              if (t.totalMinutes === 0) return null;
              const widthPct = (t.totalMinutes / totalMinsForBar) * 100;
              return (
                <div
                  key={app.id}
                  style={{ width: `${widthPct}%`, backgroundColor: app.accentHex }}
                  title={`${app.name}: ${t.totalMinutes} min (${Math.round(widthPct)}%)`}
                />
              );
            })
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PRACTICE_APPS.map((app) => {
            const t = stats.apps.find((a) => a.appId === app.id)!;
            const share =
              stats.totalMinutes > 0 ? Math.round((t.totalMinutes / totalMinsForBar) * 100) : 0;
            return (
              <div
                key={app.id}
                className="rounded-xl border border-stone-800/80 bg-stone-900/50 px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: app.accentHex }}
                  />
                  <span className="text-xs font-semibold text-stone-200">{app.name}</span>
                </div>
                <p className="tabular-nums mt-1 font-mono text-xs text-stone-400">
                  {t.totalMinutes}m · {share}%
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Unified Backup & Restore */}
      <section className="rounded-2xl border border-stone-800/90 bg-stone-950/75 p-6 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-700 bg-stone-900 text-amber-300">
            <Database className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-stone-100">Unified Backup &amp; Restore</h3>
            <p className="mt-1 text-sm text-stone-400">
              Export all four studios&apos; progress plus your hub stack in one JSON file. On
              import, choose either a <strong>Unified Hub Backup</strong> or any{' '}
              <strong>individual studio&apos;s JSON export</strong> (ThumbForge, FunkPocket,
              FlatpickForge, or PentatonicTarget).
            </p>

            <div className="mt-4 inline-flex flex-wrap items-center gap-1 rounded-xl border border-stone-800 bg-stone-900/70 p-1">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  importMode === 'merge'
                    ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Smart Merge (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  importMode === 'replace'
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Replace All
              </button>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {importMode === 'merge'
                ? 'Combines mastered lessons, favorites, best BPMs, and unique sessions across devices without overwriting or duplicating practice time.'
                : 'Overwrites local browser data for each studio included in the backup file.'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {PRACTICE_APPS.map((app) => {
                const t = stats.apps.find((a) => a.appId === app.id)!;
                return (
                  <span
                    key={app.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                      t.hasData
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-stone-800 bg-stone-900 text-stone-500'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: t.hasData ? app.accentHex : '#57534e',
                      }}
                    />
                    {app.name}: {t.hasData ? 'Synced' : 'Empty'}
                  </span>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-stone-950 transition hover:bg-amber-300"
              >
                <Download className="h-4 w-4" />
                Export Unified Backup (.json)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-4 py-2 text-sm font-medium text-stone-200 transition hover:border-stone-600 hover:bg-stone-800"
              >
                <Upload className="h-4 w-4" />
                {importMode === 'merge' ? 'Import & Smart-Merge (.json)' : 'Import & Replace (.json)'}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {statusMessage && (
              <div
                className={`mt-4 space-y-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  statusMessage.kind === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-red-500/35 bg-red-500/10 text-red-200'
                }`}
              >
                <div className="inline-flex items-center gap-2">
                  {statusMessage.kind === 'success' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  <span>{statusMessage.text}</span>
                </div>
                {statusMessage.deltas && statusMessage.deltas.length > 0 && (
                  <ul className="space-y-1 pl-5 font-mono text-[11px] text-emerald-100/90">
                    {statusMessage.deltas.map((d) => {
                      const app = getAppById(d.appId);
                      return (
                        <li key={d.appId}>
                          <span style={{ color: app.accentHex }}>{app.name}:</span>{' '}
                          {d.mode === 'merge'
                            ? `${d.totalCompleted} mastered (+${d.addedCompleted} new, +${d.addedSessions} sessions, ${d.improvedBests} PB improved)`
                            : `replaced with ${d.totalCompleted} mastered, ${d.addedSessions} sessions`}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Unified Recent Sessions */}
      <section className="rounded-2xl border border-stone-800/90 bg-stone-950/75 p-6 shadow-lg">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-stone-400" />
            <h3 className="text-lg font-semibold text-stone-100">Unified Recent Sessions</h3>
          </div>
          <span className="font-mono text-xs text-stone-500">
            Showing latest {stats.recentSessions.length}
          </span>
        </div>

        {stats.recentSessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-800 bg-stone-900/30 px-4 py-10 text-center">
            <p className="text-sm font-medium text-stone-300">No sessions recorded yet</p>
            <p className="mt-1 text-xs text-stone-500">
              Complete a routine in ThumbForge, FunkPocket, FlatpickForge, or PentatonicTarget and
              it will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-800/80">
            {stats.recentSessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium"
                    style={{
                      borderColor: `${session.accentHex}44`,
                      backgroundColor: `${session.accentHex}15`,
                      color: session.accentHex,
                    }}
                  >
                    {session.appName}
                  </span>
                  <span className="text-sm font-medium text-stone-200">{session.label}</span>
                  {session.rating && (
                    <span className="rounded-md bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-stone-400">
                      {session.rating}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 font-mono text-xs text-stone-400">
                  <span className="tabular-nums text-stone-200">
                    {session.peakBpm > 0 ? `${session.peakBpm} BPM` : '—'}
                  </span>
                  <span className="tabular-nums">
                    {session.durationMinutes > 0 ? `${session.durationMinutes}m` : '—'}
                  </span>
                  <span className="min-w-[100px] text-right text-stone-500">
                    {formatSessionDate(session.timestampMs, session.dateKey)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
