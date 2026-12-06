export interface ActiveFailureLog {
  errorCode: string;
  process: string;
  timestamp: string;
  message: string;
  severity: string;
  slaMinutesRemaining: number;
  rawLogLines: string[];
}

export interface SopRunbook {
  id: string;
  title: string;
  cause: string;
  businessImpact: string;
  recommendedAction: string;
  steps: string[];
}

export interface HistoricalIncident {
  id: string;
  date: string;
  field: string;
  mttrMinutes: number;
  resolution: string;
}

export interface IncidentHistory90D {
  count: number;
  avgMttrMinutes: number;
  rootCauseConfidence: number;
  records: HistoricalIncident[];
}

export interface DraftTicket {
  ticketId: string;
  priority: string;
  category: string;
  process: string;
  errorCode: string;
  summary: string;
  recommendedAction: string;
  status: 'LOCKED_DRAFT' | 'CONFIRMED';
  confirmedAt?: string;
  confirmedVia?: 'Verbal Confirmation' | 'Operator Button Confirmation';
}

export const ACTIVE_FAILURE_LOG: ActiveFailureLog = {
  errorCode: 'APP-204',
  process: 'PAYROLL_BATCH_17',
  timestamp: '2026-12-06 04:12:18 UTC',
  message: 'Invalid numeric field detected in employee feed (Record #1042, Field: GROSS_COMP).',
  severity: 'P2 High',
  slaMinutesRemaining: 45,
  rawLogLines: [
    '[2026-12-06 04:12:14 UTC] INFO  SCHEDULER   Starting job PAYROLL_BATCH_17 (cycle=BIWEEKLY_24)',
    '[2026-12-06 04:12:16 UTC] INFO  INGEST_HR   Loaded upstream HR feed: 1,500 employee records',
    '[2026-12-06 04:12:18 UTC] ERROR VALIDATOR   ERROR_CODE: APP-204 | PROCESS: PAYROLL_BATCH_17',
    '[2026-12-06 04:12:18 UTC] ERROR VALIDATOR   Invalid numeric field detected in employee feed (Record #1042, Field: GROSS_COMP).',
    '[2026-12-06 04:12:18 UTC] WARN  SCHEDULER   Batch halted safely. 0 disbursements committed. SLA breach in 45m.',
  ],
};

export const SOP_RUNBOOK: SopRunbook = {
  id: 'SOP-APP-204',
  title: 'Malformed HR Employee Feed Recovery',
  cause: 'APP-204 occurs when malformed employee records are received from upstream HR feed systems.',
  businessImpact: 'Bi-weekly payroll processing delayed for approximately 1,500 employees; SLA breach in 45 minutes.',
  recommendedAction: 'Validate employee file schema, quarantine/fix Record #1042, and rerun PAYROLL_BATCH_17.',
  steps: [
    'Validate upstream employee feed schema against numeric constraints for GROSS_COMP.',
    'Quarantine or correct malformed Record #1042 in staging feed.',
    'Rerun PAYROLL_BATCH_17 and verify zero-error batch completion before SLA deadline.',
  ],
};

export const INCIDENT_HISTORY_90D: IncidentHistory90D = {
  count: 3,
  avgMttrMinutes: 28,
  rootCauseConfidence: 93,
  records: [
    {
      id: 'INC008412',
      date: '2026-09-18',
      field: 'GROSS_COMP',
      mttrMinutes: 26,
      resolution: 'Record quarantined & batch rerun',
    },
    {
      id: 'INC008749',
      date: '2026-10-21',
      field: 'GROSS_COMP',
      mttrMinutes: 31,
      resolution: 'Upstream HR numeric format patched',
    },
    {
      id: 'INC008931',
      date: '2026-11-14',
      field: 'GROSS_COMP',
      mttrMinutes: 27,
      resolution: 'Schema validated & rerun clean',
    },
  ],
};

export const INITIAL_DRAFT_TICKET: DraftTicket = {
  ticketId: 'INC009104',
  priority: 'P2',
  category: 'Processing Failure',
  process: 'PAYROLL_BATCH_17',
  errorCode: 'APP-204',
  summary: 'Payroll Batch 17 failed due to invalid employee feed data',
  recommendedAction: 'Validate employee file schema, quarantine/fix Record #1042 (GROSS_COMP), and rerun PAYROLL_BATCH_17.',
  status: 'LOCKED_DRAFT',
};

export const SAMPLE_VOICE_PROMPTS: string[] = [
  'Why did Payroll Batch 17 fail?',
  'How many times did this happen in 90 days?',
  'What is the business impact and fix?',
  'Yes, submit the P2 ticket now',
];

export const DEFAULT_EXECUTIVE_UPDATE = {
  subject: 'P2 Operations Advisory: Bi-Weekly Payroll Batch Processing Delay (APP-204)',
  body: `Current Status: The automated bi-weekly payroll batch (PAYROLL_BATCH_17) paused at 04:12 UTC after detecting a single malformed compensation entry (Record #1042) from the upstream HR feed. No incorrect payments were issued.

Business Impact: Approximately 1,500 employees could experience a payroll processing delay if unresolved within our 45-minute SLA window.

Action Underway: Operations has matched this issue with 93% confidence to Runbook SOP-APP-204 (3 prior occurrences in the last 90 days, resolved cleanly). The team is validating the feed schema, isolating Record #1042, and preparing to rerun the batch immediately.`,
};

export const GROUNDED_KB_PROMPT = `
SYNTHETIC ENTERPRISE KNOWLEDGE BASE (100% SYNTHETIC DEMO DATA — GROUND EVERY RESPONSE STRICTLY IN THESE FACTS):

[ACTIVE FAILURE LOG]
- ERROR_CODE: ${ACTIVE_FAILURE_LOG.errorCode}
- PROCESS: ${ACTIVE_FAILURE_LOG.process}
- TIMESTAMP: ${ACTIVE_FAILURE_LOG.timestamp}
- MESSAGE: ${ACTIVE_FAILURE_LOG.message}

[MATCHED SOP RUNBOOK: ${SOP_RUNBOOK.id}]
- Root Cause: ${SOP_RUNBOOK.cause}
- Business Impact: ${SOP_RUNBOOK.businessImpact}
- Recommended Action: ${SOP_RUNBOOK.recommendedAction}

[90-DAY INCIDENT HISTORY]
- Similar APP-204 incidents in last 90 days: ${INCIDENT_HISTORY_90D.count}
- Average manual recovery time (MTTR): ${INCIDENT_HISTORY_90D.avgMttrMinutes} minutes
- Root-cause match confidence: ${INCIDENT_HISTORY_90D.rootCauseConfidence}%

[DRAFT SERVICENOW TICKET]
- Ticket ID (ONLY assigned after explicit human confirmation): ${INITIAL_DRAFT_TICKET.ticketId}
- Priority: ${INITIAL_DRAFT_TICKET.priority}
- Category: ${INITIAL_DRAFT_TICKET.category}
- Summary: ${INITIAL_DRAFT_TICKET.summary}
`.trim();
