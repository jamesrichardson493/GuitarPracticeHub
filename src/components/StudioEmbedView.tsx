import { ArrowLeft, CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { PRACTICE_APPS, getAppById, resolveAppUrl } from '../config/apps';
import type { AppId, LaunchMode } from '../types/hub';

interface StudioEmbedViewProps {
  activeAppId: AppId;
  launchMode: LaunchMode;
  hostname: string;
  stackMode: boolean;
  dailyStack: AppId[];
  onSwitchApp: (appId: AppId) => void;
  onExitToHub: () => void;
  onCompleteStackStep: (appId: AppId) => void;
}

export function StudioEmbedView({
  activeAppId,
  launchMode,
  hostname,
  stackMode,
  dailyStack,
  onSwitchApp,
  onExitToHub,
  onCompleteStackStep,
}: StudioEmbedViewProps) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const activeApp = getAppById(activeAppId);
  const activeUrl = resolveAppUrl(activeApp, launchMode, hostname);

  const stackIndex = dailyStack.indexOf(activeAppId);
  const isInStack = stackMode && stackIndex >= 0;
  const isLastStep = isInStack && stackIndex === dailyStack.length - 1;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0c0a09]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-stone-800/90 bg-stone-950/95 px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToHub}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-200 transition hover:border-stone-700 hover:bg-stone-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Hub
          </button>

          <div className="hidden items-center gap-1 rounded-lg border border-stone-800/80 bg-stone-900/60 p-0.5 md:flex">
            {PRACTICE_APPS.map((app) => {
              const isActive = app.id === activeAppId;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onSwitchApp(app.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    isActive
                      ? 'bg-stone-800 text-stone-100 shadow-sm'
                      : 'text-stone-400 hover:bg-stone-800/50 hover:text-stone-200'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: app.accentHex,
                      opacity: isActive ? 1 : 0.45,
                    }}
                  />
                  {app.name}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Switch practice studio"
            value={activeAppId}
            onChange={(e) => onSwitchApp(e.target.value as AppId)}
            className="rounded-lg border border-stone-800 bg-stone-900 px-2 py-1 text-xs font-medium text-stone-100 md:hidden"
          >
            {PRACTICE_APPS.map((app) => (
              <option key={app.id} value={app.id} className="bg-stone-900">
                {app.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {isInStack && (
            <div className="flex items-center gap-2">
              <span className="hidden rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-300 sm:inline-block">
                Stack {stackIndex + 1}/{dailyStack.length}
              </span>
              <button
                type="button"
                onClick={() => onCompleteStackStep(activeAppId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-2.5 py-1 text-xs font-semibold text-stone-950 transition hover:bg-emerald-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isLastStep ? 'Finish Stack' : 'Done & Next →'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center justify-center rounded-lg border border-stone-800 bg-stone-900 p-1.5 text-stone-300 transition hover:border-stone-700 hover:text-stone-100"
            title="Reload studio"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <a
            href={activeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-xs font-medium text-stone-300 transition hover:border-stone-700 hover:text-stone-100"
            title="Open studio in new browser tab"
          >
            <span className="hidden sm:inline">New Tab</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      <iframe
        key={`${activeApp.id}-${activeUrl}-${reloadNonce}`}
        title={activeApp.name}
        src={activeUrl}
        className="w-full flex-1 border-0 bg-[#0c0a09]"
        allow="autoplay; clipboard-write"
      />
    </div>
  );
}
