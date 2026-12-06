import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { DraftTicket } from '../data/incidentContext';

interface ExecutiveUpdate {
  subject: string;
  body: string;
}

interface GovernancePanelProps {
  ticket: DraftTicket;
  executiveUpdate: ExecutiveUpdate;
  isRefreshingBrief: boolean;
  onConfirmTicketButton: () => void;
  onRefreshExecutiveUpdate: () => void;
}

export function GovernancePanel({
  ticket,
  executiveUpdate,
  isRefreshingBrief,
  onConfirmTicketButton,
  onRefreshExecutiveUpdate,
}: GovernancePanelProps) {
  const [copied, setCopied] = useState(false);

  const isConfirmed = ticket.status === 'CONFIRMED';

  const handleCopyBrief = async () => {
    const statusLine = isConfirmed
      ? `Ticket Reference: ${ticket.ticketId} (Confirmed & Logged ${ticket.confirmedAt ?? ''})`
      : 'Ticket Reference: Draft P2 Prepared (Awaiting Operator Confirmation)';

    const formatted = `${executiveUpdate.subject}\n${statusLine}\n\n${executiveUpdate.body}`;

    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy via textarea if clipboard permission is restricted in iframe
      const textarea = document.createElement('textarea');
      textarea.value = formatted;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <aside className="flex flex-col gap-5">
      {/* Top Card: Human-Confirmed Governance Gate & Draft P2 Ticket */}
      <section
        className={`rounded-xl border transition-colors duration-200 ${
          isConfirmed
            ? 'border-emerald-500/40 bg-[#0E1C19]'
            : 'border-slate-800 bg-[#111827]'
        }`}
      >
        {/* Ticket Status Header */}
        <div
          className={`flex items-center justify-between gap-2 border-b px-5 py-3.5 ${
            isConfirmed ? 'border-emerald-500/25' : 'border-slate-800/90'
          }`}
        >
          <h2 className="text-sm font-semibold text-slate-100">
            Draft P2 Incident Ticket
          </h2>
          <span className="font-mono text-xs text-slate-400">
            ServiceNow / Jira
          </span>
        </div>

        {/* Explicit Semantic Gate Status Strip (Icon + Text — never color-only) */}
        <div
          className={`flex items-center gap-2.5 border-b px-5 py-3 text-xs font-semibold ${
            isConfirmed
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-800/90 bg-amber-500/10 text-amber-300'
          }`}
        >
          {isConfirmed ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : (
            <Lock className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          )}
          <span>
            {isConfirmed
              ? `Write Authorized & Logged — Ticket ${ticket.ticketId}`
              : 'Write Blocked — Awaiting Verbal Confirmation'}
          </span>
        </div>

        {/* Structured Ticket Fields */}
        <div className="space-y-3.5 p-5 text-xs">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-slate-400">Ticket ID</span>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  isConfirmed ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {isConfirmed ? ticket.ticketId : `Locked (${ticket.ticketId})`}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Priority / Category</span>
              <p className="mt-0.5 font-medium text-slate-100">
                {ticket.priority} · {ticket.category}
              </p>
            </div>
          </div>

          <div>
            <span className="text-slate-400">Summary</span>
            <p className="mt-0.5 text-sm font-medium text-slate-100">
              {ticket.summary}
            </p>
          </div>

          <div>
            <span className="text-slate-400">Grounded Remediation Plan</span>
            <p className="mt-0.5 leading-relaxed text-slate-300">
              {ticket.recommendedAction}
            </p>
          </div>

          {/* Human-in-the-Loop Action or Audit Trail */}
          <div className="border-t border-slate-800/80 pt-4">
            {isConfirmed ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-emerald-300">
                  <span className="font-medium">Authorization Channel</span>
                  <span className="font-mono">{ticket.confirmedVia}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Logged Timestamp (UTC)</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {ticket.confirmedAt}
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={onConfirmTicketButton}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Confirm &amp; Submit Ticket</span>
                </button>
                <p className="mt-2.5 text-center text-[11px] text-slate-400">
                  AI writes stay locked until you click above or say &ldquo;Yes, submit the P2 ticket now&rdquo;.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Card: Copyable Executive Stakeholder Update */}
      <section className="flex flex-1 flex-col rounded-xl border border-slate-800 bg-[#111827]">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-100">
              Executive Stakeholder Update
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshExecutiveUpdate}
              disabled={isRefreshingBrief}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isRefreshingBrief ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleCopyBrief}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-800 px-3 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                  <span>Copy Update</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 p-5 text-xs leading-relaxed">
          <div className="border-b border-slate-800/80 pb-2.5">
            <span className="text-slate-400">Subject</span>
            <p className="mt-0.5 text-sm font-semibold text-slate-100">
              {executiveUpdate.subject}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              {isConfirmed
                ? `Status: Ticket ${ticket.ticketId} Logged · Remediation Active`
                : 'Status: Draft Ticket Pending Approval · No Erroneous Payments Issued'}
            </p>
          </div>

          <div className="whitespace-pre-line text-slate-300">
            {executiveUpdate.body}
          </div>
        </div>
      </section>
    </aside>
  );
}
