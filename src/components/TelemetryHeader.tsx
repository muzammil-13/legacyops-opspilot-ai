import { RotateCcw, ShieldAlert, Volume2, VolumeX } from 'lucide-react';

export interface SessionTelemetry {
  totalPromptTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  lastLatencyMs: number | null;
  turnCount: number;
  bargeInCount: number;
  resolvedSeconds: number | null;
}

interface TelemetryHeaderProps {
  telemetry: SessionTelemetry;
  ticketConfirmed: boolean;
  voiceOutputEnabled: boolean;
  onToggleVoiceOutput: () => void;
  onResetDemo: () => void;
}

export function TelemetryHeader({
  telemetry,
  ticketConfirmed,
  voiceOutputEnabled,
  onToggleVoiceOutput,
  onResetDemo,
}: TelemetryHeaderProps) {
  const formattedCost = `$${telemetry.totalCostUsd.toFixed(5)}`;
  const mttrDisplay =
    telemetry.resolvedSeconds !== null
      ? `28 mins -> ${telemetry.resolvedSeconds} secs`
      : '28 mins -> 25 secs';

  return (
    <header className="border-b border-slate-800 bg-[#0D1424]">
      {/* Primary Brand & Controls Row */}
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-6 px-5 py-3.5 lg:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-50">
              LegacyOps / OpsPilot AI
            </span>
          </div>

          <div className="hidden items-center gap-2 text-xs text-slate-400 md:flex truncate">
            <span aria-hidden="true" className="text-slate-700">
              /
            </span>
            <span className="font-medium text-slate-300">Incident War-Room</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono text-slate-300">PAYROLL_BATCH_17</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className={ticketConfirmed ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
              {ticketConfirmed ? 'P2 Logged (INC009104)' : 'Active P2 Alert (APP-204)'}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>Synthetic Data Mode</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleVoiceOutput}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0"
            aria-pressed={voiceOutputEnabled}
          >
            {voiceOutputEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{voiceOutputEnabled ? 'Voice Audio On' : 'Voice Muted'}</span>
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900 px-3.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Session</span>
          </button>
        </div>
      </div>

      {/* Persistent 4-Metric Real-Time Per-Incident Cost & ROI Strip */}
      <div className="border-t border-slate-800/90 bg-[#0A101E]">
        <div className="mx-auto grid max-w-[1600px] grid-cols-2 divide-y divide-slate-800/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="flex items-baseline justify-between gap-3 px-5 py-2.5 lg:px-6">
            <div>
              <p className="text-xs font-medium text-slate-400">Per-Incident Cost</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-50 tabular-nums">
                {formattedCost}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {telemetry.turnCount === 0 ? 'Metered live' : `${telemetry.turnCount} turn${telemetry.turnCount === 1 ? '' : 's'}`}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3 px-5 py-2.5 lg:px-6">
            <div>
              <p className="text-xs font-medium text-slate-400">Tokens Used</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-slate-50 tabular-nums">
                {telemetry.totalTokens.toLocaleString()}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {telemetry.totalPromptTokens} in / {telemetry.totalOutputTokens} out
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3 px-5 py-2.5 lg:px-6">
            <div>
              <p className="text-xs font-medium text-slate-400">Response Latency</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-sky-300 tabular-nums">
                {telemetry.lastLatencyMs !== null ? `${telemetry.lastLatencyMs} ms` : 'Ready'}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {telemetry.bargeInCount > 0 ? `${telemetry.bargeInCount} barge-in` : 'Low-latency voice'}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3 px-5 py-2.5 lg:px-6">
            <div>
              <p className="text-xs font-medium text-slate-400">MTTR Time Saved</p>
              <p className="mt-0.5 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                {mttrDisplay}
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-500/80 tabular-nums">
              98.5% faster
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
