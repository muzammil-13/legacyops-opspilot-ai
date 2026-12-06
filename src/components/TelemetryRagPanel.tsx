import { AlertTriangle, BookOpenCheck, History } from 'lucide-react';
import {
  ACTIVE_FAILURE_LOG,
  INCIDENT_HISTORY_90D,
  SOP_RUNBOOK,
} from '../data/incidentContext';

interface TelemetryRagPanelProps {
  ticketConfirmed: boolean;
}

export function TelemetryRagPanel({ ticketConfirmed }: TelemetryRagPanelProps) {
  return (
    <aside className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] divide-y divide-slate-800/90">
      {/* Section 1: Active Failure Log */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                ticketConfirmed ? 'text-amber-400' : 'text-red-400'
              }`}
              aria-hidden="true"
            />
            <h2 className="text-sm font-semibold text-slate-100">
              Active Batch Failure Log
            </h2>
          </div>
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              ticketConfirmed ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {ACTIVE_FAILURE_LOG.errorCode}
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <div>
            <span className="text-slate-400">Process</span>
            <p className="mt-0.5 font-mono font-medium text-slate-100">
              {ACTIVE_FAILURE_LOG.process}
            </p>
          </div>
          <div>
            <span className="text-slate-400">Timestamp</span>
            <p className="mt-0.5 font-mono text-slate-200 tabular-nums">
              2026-12-06 04:12:18 UTC
            </p>
          </div>
          <div>
            <span className="text-slate-400">Faulty Field</span>
            <p className="mt-0.5 font-mono text-amber-300">
              Record #1042 · GROSS_COMP
            </p>
          </div>
          <div>
            <span className="text-slate-400">SLA Window</span>
            <p className="mt-0.5 font-mono font-medium text-red-400 tabular-nums">
              {ACTIVE_FAILURE_LOG.slaMinutesRemaining} mins remaining
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800/90 bg-[#090F1D] p-3">
          <pre className="font-mono text-[11px] leading-relaxed text-slate-300">
            {ACTIVE_FAILURE_LOG.rawLogLines.map((line, index) => {
              const isErrorLine = line.includes('ERROR');
              const isWarnLine = line.includes('WARN');
              return (
                <div
                  key={index}
                  className={
                    isErrorLine
                      ? 'text-red-300'
                      : isWarnLine
                        ? 'text-amber-300/90'
                        : 'text-slate-400'
                  }
                >
                  {line}
                </div>
              );
            })}
          </pre>
        </div>
      </section>

      {/* Section 2: Grounded SOP Runbook */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-100">
              Matched Runbook · {SOP_RUNBOOK.id}
            </h2>
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
            {INCIDENT_HISTORY_90D.rootCauseConfidence}% match
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          {SOP_RUNBOOK.cause}
        </p>

        <div className="mt-3 text-xs leading-relaxed text-slate-300">
          <span className="font-semibold text-amber-300">Business impact: </span>
          {SOP_RUNBOOK.businessImpact}
        </div>

        <div className="mt-3.5">
          <p className="text-xs font-semibold text-slate-200">Recommended Recovery Steps</p>
          <ol className="mt-2 space-y-2 text-xs leading-relaxed text-slate-300">
            {SOP_RUNBOOK.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono text-[11px] font-semibold text-sky-400 tabular-nums">
                  0{i + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Section 3: 90-Day Incident History */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-100">
              90-Day Incident History
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {INCIDENT_HISTORY_90D.count} matches · {INCIDENT_HISTORY_90D.avgMttrMinutes}m avg MTTR
          </span>
        </div>

        <div className="mt-3 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-2 font-medium">Incident</th>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 text-right font-medium">Manual MTTR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {INCIDENT_HISTORY_90D.records.map((rec) => (
                <tr key={rec.id} className="text-slate-300">
                  <td className="py-2 font-mono text-[11px] text-slate-200">
                    {rec.id}
                  </td>
                  <td className="py-2 font-mono text-[11px] text-slate-400 tabular-nums">
                    {rec.date}
                  </td>
                  <td className="py-2 text-right font-mono text-[11px] text-slate-200 tabular-nums">
                    {rec.mttrMinutes} mins
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </aside>
  );
}
