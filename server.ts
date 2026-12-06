import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  GROUNDED_KB_PROMPT,
  INITIAL_DRAFT_TICKET,
} from './src/data/incidentContext.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('overloaded') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('500') ||
    msg.includes('INTERNAL') ||
    msg.includes('404') ||
    msg.includes('NOT_FOUND')
  );
}

function formatApiError(err: unknown, fallbackMessage: string): string {
  const msg = err instanceof Error ? err.message : fallbackMessage;
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return 'Gemini API is experiencing a brief high-demand spike (503). Please try again in a few seconds.';
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API rate limit reached (429). Please wait a few seconds or select a paid API key in Settings > Secrets.';
  }
  if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return 'Gemini API key authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.';
  }
  return msg;
}

interface ModelAttempt {
  model: string;
  apiVersion?: string;
  configOverride?: Record<string, unknown>;
}

async function generateWithFallback(
  contents: unknown,
  baseConfig: Record<string, unknown> | undefined,
  attempts: ModelAttempt[]
) {
  let lastError: unknown;

  for (const attempt of attempts) {
    const client = getAiClient(attempt.apiVersion);
    const mergedConfig =
      baseConfig || attempt.configOverride
        ? { ...(baseConfig ?? {}), ...(attempt.configOverride ?? {}) }
        : undefined;

    for (let retry = 0; retry < 2; retry += 1) {
      try {
        const response = await client.models.generateContent({
          model: attempt.model,
          contents: contents as never,
          ...(mergedConfig ? { config: mergedConfig } : {}),
        });
        return { response, modelUsed: attempt.model };
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        // If 404 NOT_FOUND on this model/version, immediately move to next model candidate
        if (msg.includes('404') || msg.includes('NOT_FOUND')) {
          break;
        }
        if (!isRetryableError(err)) {
          throw err;
        }
        if (retry === 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
    }
  }

  throw lastError ?? new Error('All Gemini model attempts failed.');
}

// Gemini Flash pricing estimates per 1M tokens for real-time ROI telemetry
const INPUT_COST_PER_1M = 0.15;
const OUTPUT_COST_PER_1M = 0.60;

function computeMetrics(
  usageMetadata:
    | {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      }
    | undefined,
  latencyMs: number
) {
  const promptTokens = usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = usageMetadata?.candidatesTokenCount ?? 0;
  const totalTokens = usageMetadata?.totalTokenCount ?? promptTokens + outputTokens;
  const costUsd =
    (promptTokens / 1_000_000) * INPUT_COST_PER_1M +
    (outputTokens / 1_000_000) * OUTPUT_COST_PER_1M;

  return {
    promptTokens,
    outputTokens,
    totalTokens,
    costUsd,
    latencyMs,
  };
}

// Strict deterministic safeguard ensuring writes NEVER fire on ambiguous or negative phrasing
function hasExplicitConfirmationIntent(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  const negativePattern =
    /\b(no|don't|do not|dont|cancel|wait|hold|stop|not yet|never|abort|decline)\b/;
  if (negativePattern.test(normalized)) {
    return false;
  }

  const affirmativePattern =
    /\b(yes|yeah|yep|confirm|approved|approve|submit|file|log|create|proceed|go ahead)\b/;
  const ticketTargetPattern =
    /\b(ticket|p2|incident|servicenow|jira|it|now|submit|confirm|proceed|go ahead)\b/;

  return affirmativePattern.test(normalized) && ticketTargetPattern.test(normalized);
}

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

const app = express();
app.use(express.json({ limit: '15mb' }));

app.post('/api/copilot/turn', async (req, res) => {
  const startTime = Date.now();
  try {
    const {
      message,
      history = [],
      ticketConfirmed = false,
      deepThinking = false,
      interruptedPrevious = false,
    } = req.body as {
      message?: string;
      history?: ChatTurnInput[];
      ticketConfirmed?: boolean;
      deepThinking?: boolean;
      interruptedPrevious?: boolean;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'A message is required.' });
      return;
    }

    const ai = getAiClient();
    const modelName = 'gemini-4-hydrogen';

    const governanceStateNote = ticketConfirmed
      ? `TICKET STATUS: CONFIRMED & LOGGED as ${INITIAL_DRAFT_TICKET.ticketId}. Do NOT ask to submit it again.`
      : `TICKET STATUS: LOCKED DRAFT (Write Blocked — Awaiting Verbal Confirmation). NEVER claim the ticket is already submitted unless confirmationDetected is true.`;

    const systemInstruction = `
You are OpsPilot AI, an enterprise incident war-room voice assistant for LegacyOps.
Use ONLY the 100% synthetic knowledge base below. Never invent real company names, clients, mainframes, or confidential employee data.

${GROUNDED_KB_PROMPT}

${governanceStateNote}

STRICT RESPONSE & GOVERNANCE RULES:
1. Keep spokenReply concise, clear, plain English suitable for spoken voice playback: ${deepThinking ? '3-4 concise sentences covering deep root-cause synthesis and preventative guardrails' : 'strictly 2-3 short sentences max'}. No markdown bullets, asterisks, or code syntax in spokenReply.
2. When diagnosing why PAYROLL_BATCH_17 failed or explaining impact/remediation while the ticket is STILL LOCKED, end spokenReply with: "Shall I submit this P2 ticket now?"
3. Set confirmationDetected=true ONLY when the user's latest message explicitly confirms submitting/logging the P2 ticket (e.g., "Yes, submit the P2 ticket now", "Confirm and submit", "Go ahead and file it"). If the user is asking a question, investigating, or saying no/wait, confirmationDetected MUST be false.
4. If confirmationDetected=true and the ticket was locked, confirm clearly in spokenReply that P2 ticket ${INITIAL_DRAFT_TICKET.ticketId} has been unlocked and logged with the human confirmation audit trail, and summarize the immediate next step (quarantine Record #1042 and rerun PAYROLL_BATCH_17).
5. ${interruptedPrevious ? 'The operator just interrupted you mid-sentence (barge-in). Answer their new question directly and immediately without apologizing excessively.' : 'Respond directly and calmly like a senior incident commander.'}
`.trim();

    const conversationContents = [
      ...history.slice(-10).map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user' as const,
        parts: [{ text: message.trim() }],
      },
    ];

    const baseConfig: Record<string, unknown> = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          spokenReply: {
            type: Type.STRING,
            description: 'Concise plain-English voice response with no markdown formatting.',
          },
          confirmationDetected: {
            type: Type.BOOLEAN,
            description: 'True ONLY if the user explicitly authorized submitting the P2 ticket in their latest message.',
          },
          reasoningSummary: {
            type: Type.STRING,
            description: 'Optional concise technical rationale or preventative schema guardrail insight.',
          },
        },
        required: ['spokenReply', 'confirmationDetected'],
      },
    };

    const { response, modelUsed } = await generateWithFallback(
      conversationContents,
      baseConfig,
      [
        {
          model: 'gemini-4-hydrogen',
          configOverride: {
            thinkingConfig: {
              thinkingLevel: deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
            },
          },
        },
        {
          model: 'gemini-3.1-flash-lite',
          configOverride: {
            thinkingConfig: {
              thinkingLevel: deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.MINIMAL,
            },
          },
        },
      ]
    );

    const latencyMs = Date.now() - startTime;
    const rawText = (response.text ?? '').trim();

    let parsed: {
      spokenReply?: string;
      confirmationDetected?: boolean;
      reasoningSummary?: string;
    } = {};

    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { spokenReply: rawText, confirmationDetected: false };
    }

    const explicitUserConfirm = hasExplicitConfirmationIntent(message);
    const shouldConfirmTicket =
      !ticketConfirmed && Boolean(parsed.confirmationDetected) && explicitUserConfirm;

    let spokenReply =
      parsed.spokenReply?.trim() ||
      'PAYROLL_BATCH_17 halted with APP-204 due to an invalid numeric value in Record #1042 GROSS_COMP. Shall I submit this P2 ticket now?';

    // Ensure strict governance alignment if model thought it confirmed without explicit user verbal confirmation
    if (!ticketConfirmed && Boolean(parsed.confirmationDetected) && !explicitUserConfirm) {
      spokenReply =
        'Write operations remain blocked until you give explicit verbal confirmation. Please say "Yes, submit the P2 ticket now" or click Confirm & Submit Ticket.';
    }

    const confirmedAt = shouldConfirmTicket ? new Date().toISOString() : undefined;

    res.json({
      spokenReply,
      reasoningSummary: parsed.reasoningSummary?.trim() || undefined,
      ticketAction: shouldConfirmTicket ? 'CONFIRM_TICKET' : 'NONE',
      confirmedTicketId: shouldConfirmTicket ? INITIAL_DRAFT_TICKET.ticketId : undefined,
      confirmedAt,
      modelUsed,
      metrics: computeMetrics(response.usageMetadata, latencyMs),
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    console.error('[api/copilot/turn]', rawMsg);
    const status = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')
      ? 503
      : rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')
        ? 429
        : rawMsg.includes('403') || rawMsg.includes('API_KEY')
          ? 403
          : 500;
    res.status(status).json({ error: formatApiError(err, 'Unexpected Gemini API error.') });
  }
});

app.post('/api/copilot/analyze-image', async (req, res) => {
  const startTime = Date.now();
  try {
    const {
      imageBase64,
      mimeType,
      prompt,
      ticketConfirmed = false,
    } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      prompt?: string;
      ticketConfirmed?: boolean;
    };

    if (!imageBase64 || !mimeType) {
      res.status(400).json({ error: 'imageBase64 and mimeType are required.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const systemInstruction = `
You are OpsPilot AI, an enterprise incident war-room vision analyst for LegacyOps.
Inspect the uploaded terminal screenshot, batch log, or operations image carefully.
Correlate any visible error codes, fields, or job names with this synthetic runbook context:

${GROUNDED_KB_PROMPT}

Return JSON with:
- spokenReply: 2-3 concise plain-English sentences summarizing what is visible in the image and the recommended remediation. ${ticketConfirmed ? 'Ticket INC009104 is already logged.' : 'If the image matches APP-204 or a processing error and the ticket is still locked, end with: "Shall I submit this P2 ticket now?"'}
- extractedSignals: array of 2-4 concise key findings (e.g., detected error code, record number, field name, status).
- matchedSop: matched runbook ID or "Custom Inspection".
`.trim();

    const { response, modelUsed } = await generateWithFallback(
      {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          {
            text:
              prompt?.trim() ||
              'Analyze this incident screenshot or batch log image, identify the root error, and correlate it with SOP-APP-204.',
          },
        ],
      },
      {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spokenReply: { type: Type.STRING },
            extractedSignals: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            matchedSop: { type: Type.STRING },
          },
          required: ['spokenReply', 'extractedSignals', 'matchedSop'],
        },
      },
      [
        { model: 'gemini-4-hydrogen' },
        { model: 'gemini-3.1-flash-lite' },
      ]
    );

    const latencyMs = Date.now() - startTime;
    const rawText = (response.text ?? '').trim();

    let parsed: {
      spokenReply?: string;
      extractedSignals?: string[];
      matchedSop?: string;
    } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        spokenReply: rawText,
        extractedSignals: ['Visual log inspection complete'],
        matchedSop: 'SOP-APP-204',
      };
    }

    res.json({
      spokenReply: parsed.spokenReply?.trim() || 'Image inspection completed.',
      extractedSignals: parsed.extractedSignals ?? [],
      matchedSop: parsed.matchedSop ?? 'SOP-APP-204',
      modelUsed,
      metrics: computeMetrics(response.usageMetadata, latencyMs),
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Unexpected image analysis error.';
    console.error('[api/copilot/analyze-image]', rawMsg);
    const status = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') ? 503 : 500;
    res.status(status).json({ error: formatApiError(err, 'Unexpected image analysis error.') });
  }
});

app.post('/api/copilot/executive-update', async (req, res) => {
  const startTime = Date.now();
  try {
    const { ticketConfirmed = false, confirmedTicketId, recentContext } = req.body as {
      ticketConfirmed?: boolean;
      confirmedTicketId?: string;
      recentContext?: string;
    };

    const prompt = `
Generate a crisp, plain-business-language Executive Stakeholder Update for leadership about the active synthetic incident.
Avoid low-level jargon; clearly state business impact (~1,500 employees, 45-min SLA window), what happened safely (zero erroneous disbursements), active remediation, and ticket status (${ticketConfirmed ? `Confirmed and tracked under ${confirmedTicketId || INITIAL_DRAFT_TICKET.ticketId}` : 'Draft P2 ticket prepared and awaiting operator confirmation'}).
${recentContext ? `Latest war-room note: ${recentContext}` : ''}

Ground strictly in:
${GROUNDED_KB_PROMPT}
`.trim();

    const { response, modelUsed } = await generateWithFallback(
      prompt,
      {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: { type: Type.STRING },
            body: { type: Type.STRING },
          },
          required: ['subject', 'body'],
        },
      },
      [
        {
          model: 'gemini-4-hydrogen',
          configOverride: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        },
        { model: 'gemini-3.1-flash-lite' },
      ]
    );

    const latencyMs = Date.now() - startTime;
    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      subject?: string;
      body?: string;
    };

    res.json({
      subject: parsed.subject?.trim() || 'P2 Operations Advisory: Payroll Batch Delay (APP-204)',
      body: parsed.body?.trim() || '',
      modelUsed,
      metrics: computeMetrics(response.usageMetadata, latencyMs),
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Failed to refresh executive update.';
    console.error('[api/copilot/executive-update]', rawMsg);
    const status = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') ? 503 : 500;
    res.status(status).json({ error: formatApiError(err, 'Failed to refresh executive update.') });
  }
});

app.post('/api/copilot/transcribe', async (req, res) => {
  const startTime = Date.now();
  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'audioBase64 is required.' });
      return;
    }

    const cleanBase64 = audioBase64.includes(',')
      ? audioBase64.split(',')[1]
      : audioBase64;
    const rawMime = (mimeType || 'audio/webm').split(';')[0].trim();
    const supportedMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';

    const transcribeContents = {
      parts: [
        {
          inlineData: {
            mimeType: supportedMime,
            data: cleanBase64,
          },
        },
        {
          text: 'Transcribe this spoken voice query accurately into plain text. Return only the spoken words with no extra commentary, timestamps, quotes, or formatting. If no intelligible speech is present, return an empty string. Domain terms may include PAYROLL_BATCH_17, APP-204, SOP-APP-204, GROSS_COMP, Record 1042, P2 ticket, ServiceNow, MTTR.',
        },
      ],
    };

    const { response, modelUsed } = await generateWithFallback(
      transcribeContents,
      undefined,
      [
        { model: 'gemini-3.1-flash-lite' },
        {
          model: 'gemini-4-hydrogen',
          configOverride: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        },
        { model: 'gemini-3.5-transcribe', apiVersion: 'v1beta' },
      ]
    );

    const latencyMs = Date.now() - startTime;
    const transcript = (response.text ?? '').trim();

    res.json({
      transcript,
      modelUsed,
      metrics: computeMetrics(response.usageMetadata, latencyMs),
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Voice transcription failed.';
    console.error('[api/copilot/transcribe]', rawMsg);
    const status = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') ? 503 : 500;
    res.status(status).json({ error: formatApiError(err, 'Voice transcription failed.') });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `LegacyOps / OpsPilot AI server running on http://localhost:${PORT} (bound to 0.0.0.0:${PORT})`
    );
  });
}

startServer();
