import { Clock, Database, Guitar, Layers, LayoutGrid, RefreshCw } from 'lucide-react';
import { TOTAL_SUITE_LESSONS } from '../config/apps';
import type { HubView, LaunchMode } from '../types/hub';

interface TopBarProps {
  activeView: Exclude<HubView, 'studio'>;
  onSelectView: (view: Exclude<HubView, 'studio'>) => void;
  launchMode: LaunchMode;
  onChangeLaunchMode: (mode: LaunchMode) => void;
  onSync: () => void;
  isSameOrigin: boolean;
}

const NAV_ITEMS: Array<{
  id: Exclude<HubView, 'studio'>;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'stack', label: 'Daily Stack', icon: Layers },
  { id: 'activity', label: 'Activity & Backup', icon: Clock },
];

export function TopBar({
  activeView,
  onSelectView,
  launchMode,
  onChangeLaunchMode,
  onSync,
  isSameOrigin,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-800/80 bg-[#0c0a09]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectView('dashboard')}
          className="group flex items-center gap-3 text-left"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/20 via-stone-900 to-emerald-500/15 shadow-lg shadow-amber-950/30 transition group-hover:border-amber-400/60">
            <Guitar className="h-5 w-5 text-amber-300" />
          </div>
          <div>
            <h1 className="font-[var(--font-display)] text-lg font-bold leading-tight tracking-tight text-stone-100">
              Guitar Practice Hub
            </h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-stone-400">
              4 Studios · {TOTAL_SUITE_LESSONS} Lessons
            </p>
          </div>
        </button>

        <nav className="flex items-center gap-1 rounded-xl border border-stone-800/90 bg-stone-950/80 p-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-stone-800 text-stone-100 shadow-sm'
                    : 'text-stone-400 hover:bg-stone-900/70 hover:text-stone-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-stone-800/90 bg-stone-950/80 px-2.5 py-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                isSameOrigin ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]' : 'bg-amber-400'
              }`}
              title={
                isSameOrigin
                  ? 'Same-origin mode active: live cross-app progress sync enabled'
                  : 'External dev port mode: progress sync requires same-origin mode'
              }
            />
            <label htmlFor="launch-mode-select" className="sr-only">
              Launch Mode
            </label>
            <select
              id="launch-mode-select"
              value={launchMode}
              onChange={(e) => onChangeLaunchMode(e.target.value as LaunchMode)}
              className="bg-transparent font-mono text-xs text-stone-200 outline-none"
            >
              <option value="auto" className="bg-stone-900 text-stone-100">
                Auto (Same-Origin)
              </option>
              <option value="github-pages" className="bg-stone-900 text-stone-100">
                GitHub Pages
              </option>
              <option value="local-dev" className="bg-stone-900 text-stone-100">
                Local Dev Ports
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => onSelectView('activity')}
            className="hidden items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20 lg:inline-flex"
            title="Export or Smart-Merge JSON backup"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Backup / Merge</span>
          </button>

          <button
            type="button"
            onClick={onSync}
            className="flex items-center gap-1.5 rounded-xl border border-stone-800/90 bg-stone-950/80 px-3 py-1.5 text-xs font-medium text-stone-300 transition hover:border-stone-700 hover:bg-stone-900 hover:text-stone-100"
            title="Refresh progress from localStorage"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sync</span>
          </button>
        </div>
      </div>
    </header>
  );
}
