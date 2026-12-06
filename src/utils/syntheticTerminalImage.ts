/**
 * Generates a 100% synthetic batch scheduler terminal screenshot (PNG Data URL)
 * in-browser so evaluators can test Gemini multimodal log screenshot inspection
 * even without a local screenshot file on hand.
 */
export function createSyntheticTerminalCapture(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Dark terminal background
  ctx.fillStyle = '#090E1A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top bar
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, canvas.width, 44);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(canvas.width, 44);
  ctx.stroke();

  // Header label
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 14px monospace';
  ctx.fillText('SYNTHETIC BATCH CONSOLE — PAYROLL_BATCH_17 (NODE: SCHED-04)', 24, 27);

  ctx.fillStyle = '#F87171';
  ctx.font = '600 13px monospace';
  ctx.fillText('STATUS: HALTED [APP-204]', 740, 27);

  const lines: Array<{ text: string; color: string }> = [
    { text: '$ tail -n 12 /var/log/batch/payroll_batch_17.log', color: '#38BDF8' },
    { text: '[2026-12-06 04:12:14 UTC] INFO  SCHEDULER   Starting job PAYROLL_BATCH_17 (cycle=BIWEEKLY_24)', color: '#94A3B8' },
    { text: '[2026-12-06 04:12:15 UTC] INFO  INGEST_HR   Connecting to synthetic upstream HR feed...', color: '#94A3B8' },
    { text: '[2026-12-06 04:12:16 UTC] INFO  INGEST_HR   Loaded 1,500 synthetic employee records (checksum OK)', color: '#94A3B8' },
    { text: '[2026-12-06 04:12:17 UTC] INFO  VALIDATOR   Running numeric schema checks on GROSS_COMP...', color: '#CBD5E1' },
    { text: '[2026-12-06 04:12:18 UTC] ERROR VALIDATOR   ERROR_CODE: APP-204 | PROCESS: PAYROLL_BATCH_17', color: '#F87171' },
    { text: '[2026-12-06 04:12:18 UTC] ERROR VALIDATOR   Invalid numeric field detected in employee feed', color: '#FCA5A5' },
    { text: '                                            -> Record #1042 | Field: GROSS_COMP | Value: "$4,820.OO"', color: '#FBBF24' },
    { text: '[2026-12-06 04:12:18 UTC] WARN  SCHEDULER   Transaction rolled back. 0 disbursements committed.', color: '#FBBF24' },
    { text: '[2026-12-06 04:12:18 UTC] WARN  SLA_WATCH   Bi-weekly SLA breach threshold: 45 minutes remaining.', color: '#FBBF24' },
    { text: '[2026-12-06 04:12:19 UTC] INFO  RUNBOOK     Suggested SOP match: SOP-APP-204 (Confidence: 93%)', color: '#34D399' },
    { text: '$ _', color: '#38BDF8' },
  ];

  ctx.font = '15px monospace';
  lines.forEach((line, idx) => {
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, 24, 86 + idx * 34);
  });

  return canvas.toDataURL('image/png');
}
