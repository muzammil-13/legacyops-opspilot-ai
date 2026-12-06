import { useCallback, useRef, useState } from 'react';
import {
  DEFAULT_EXECUTIVE_UPDATE,
  INITIAL_DRAFT_TICKET,
  type DraftTicket,
} from './data/incidentContext';
import { useVoiceBridge } from './hooks/useVoiceBridge';
import {
  TelemetryHeader,
  type SessionTelemetry,
} from './components/TelemetryHeader';
import { TelemetryRagPanel } from './components/TelemetryRagPanel';
import {
  VoiceWarRoomPanel,
  type TranscriptMessage,
} from './components/VoiceWarRoomPanel';
import { GovernancePanel } from './components/GovernancePanel';
import { createSyntheticTerminalCapture } from './utils/syntheticTerminalImage';

function formatUtcClock(date = new Date()): string {
  return date.toISOString().slice(11, 19) + ' UTC';
}

function formatUtcTimestamp(date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function createInitialMessages(): TranscriptMessage[] {
  return [
    {
      id: 'welcome-brief',
      role: 'assistant',
      text: 'OpsPilot AI is connected to synthetic batch telemetry. PAYROLL_BATCH_17 halted with error APP-204 (93% match to SOP-APP-204), and a Draft P2 ticket is locked pending your confirmation. Speak to Copilot or select a sample voice prompt to begin.',
      timestamp: formatUtcClock(),
    },
  ];
}

const INITIAL_TELEMETRY: SessionTelemetry = {
  totalPromptTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  totalCostUsd: 0,
  lastLatencyMs: null,
  turnCount: 0,
  bargeInCount: 0,
  resolvedSeconds: null,
};

export default function App() {
  const [messages, setMessages] = useState<TranscriptMessage[]>(createInitialMessages);
  const [ticket, setTicket] = useState<DraftTicket>(INITIAL_DRAFT_TICKET);
  const [telemetry, setTelemetry] = useState<SessionTelemetry>(INITIAL_TELEMETRY);
  const [deepThinking, setDeepThinking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isRefreshingBrief, setIsRefreshingBrief] = useState(false);
  const [executiveUpdate, setExecutiveUpdate] = useState(DEFAULT_EXECUTIVE_UPDATE);

  const sessionStartRef = useRef<number>(Date.now());
  const messagesRef = useRef<TranscriptMessage[]>(messages);
  messagesRef.current = messages;
  const ticketRef = useRef<DraftTicket>(ticket);
  ticketRef.current = ticket;
  const deepThinkingRef = useRef<boolean>(deepThinking);
  deepThinkingRef.current = deepThinking;

  const markLatestAssistantInterrupted = useCallback(() => {
    setMessages((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i].role === 'assistant') {
          next[i] = { ...next[i], wasInterrupted: true };
          break;
        }
      }
      return next;
    });
    setTelemetry((prev) => ({
      ...prev,
      bargeInCount: prev.bargeInCount + 1,
    }));
  }, []);

  const applyMetrics = useCallback(
    (metrics?: {
      promptTokens: number;
      outputTokens: number;
      totalTokens: number;
      costUsd: number;
      latencyMs: number;
    }) => {
      if (!metrics) return;
      setTelemetry((prev) => ({
        ...prev,
        totalPromptTokens: prev.totalPromptTokens + metrics.promptTokens,
        totalOutputTokens: prev.totalOutputTokens + metrics.outputTokens,
        totalTokens: prev.totalTokens + metrics.totalTokens,
        totalCostUsd: prev.totalCostUsd + metrics.costUsd,
        lastLatencyMs: metrics.latencyMs,
        turnCount: prev.turnCount + 1,
      }));
    },
    []
  );

  const confirmTicketState = useCallback(
    (via: 'Verbal Confirmation' | 'Operator Button Confirmation', isoDate?: string) => {
      const confirmedStamp = formatUtcTimestamp(isoDate ? new Date(isoDate) : new Date());
      const elapsedSec = Math.max(
        18,
        Math.min(59, Math.round((Date.now() - sessionStartRef.current) / 1000))
      );

      setTicket((prev) => ({
        ...prev,
        status: 'CONFIRMED',
        confirmedAt: confirmedStamp,
        confirmedVia: via,
      }));

      setTelemetry((prev) => ({
        ...prev,
        resolvedSeconds: prev.resolvedSeconds ?? elapsedSec,
      }));

      setExecutiveUpdate((prev) => ({
        ...prev,
        body: prev.body.includes('INC009104')
          ? prev.body
          : `${prev.body}\n\nIncident Tracking: P2 Ticket ${INITIAL_DRAFT_TICKET.ticketId} was formally confirmed via ${via} at ${confirmedStamp}.`,
      }));
    },
    []
  );

  const sendCopilotQueryRef = useRef<
    (text: string, wasBargeIn?: boolean) => Promise<void>
  >(async () => {});

  const voiceBridge = useVoiceBridge({
    onFinalTranscript: (transcript, wasBargeIn, transcribeMetrics) => {
      if (transcribeMetrics) {
        applyMetrics(transcribeMetrics);
      }
      void sendCopilotQueryRef.current(transcript, wasBargeIn);
    },
    onSpeechInterrupted: markLatestAssistantInterrupted,
  });

  const sendCopilotQuery = useCallback(
    async (rawText: string, explicitBargeIn = false) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      // If copilot is mid-sentence when user clicks a sample chip or submits text, trigger true barge-in
      const interruptedNow = voiceBridge.stopSpeaking(true);
      const wasBargeIn = explicitBargeIn || interruptedNow;

      const userMessage: TranscriptMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: trimmed,
        timestamp: formatUtcClock(),
        wasBargeIn,
      };

      const historyPayload = messagesRef.current
        .filter((m) => m.id !== 'welcome-brief')
        .map((m) => ({
          role: m.role === 'user' ? ('user' as const) : ('model' as const),
          text: m.text,
        }));

      setMessages((prev) => [...prev, userMessage]);
      setIsThinking(true);

      try {
        const res = await fetch('/api/copilot/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: historyPayload,
            ticketConfirmed: ticketRef.current.status === 'CONFIRMED',
            deepThinking: deepThinkingRef.current,
            interruptedPrevious: wasBargeIn,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Request failed with status ${res.status}`);
        }

        applyMetrics(data.metrics);

        let confirmedEventId: string | undefined;
        if (
          data.ticketAction === 'CONFIRM_TICKET' &&
          ticketRef.current.status !== 'CONFIRMED'
        ) {
          confirmedEventId = data.confirmedTicketId || INITIAL_DRAFT_TICKET.ticketId;
          confirmTicketState('Verbal Confirmation', data.confirmedAt);
        }

        const assistantMessage: TranscriptMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.spokenReply,
          timestamp: formatUtcClock(),
          modelUsed: deepThinkingRef.current
            ? `${data.modelUsed} · High Thinking`
            : data.modelUsed,
          latencyMs: data.metrics?.latencyMs,
          tokens: data.metrics?.totalTokens,
          reasoningSummary: data.reasoningSummary,
          ticketConfirmedEvent: confirmedEventId,
        };

        setMessages((prev) => [...prev, assistantMessage]);
        voiceBridge.speakText(data.spokenReply);
      } catch (err: unknown) {
        const errText =
          err instanceof Error
            ? err.message
            : 'Unable to reach OpsPilot AI backend.';
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: 'assistant',
            text: `Gemini API call failed: ${errText}`,
            timestamp: formatUtcClock(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [applyMetrics, confirmTicketState, voiceBridge]
  );

  sendCopilotQueryRef.current = sendCopilotQuery;

  const handleAnalyzeImage = useCallback(
    async (dataUrl: string, mimeType: string, label: string) => {
      const interruptedNow = voiceBridge.stopSpeaking(true);

      setMessages((prev) => [
        ...prev,
        {
          id: `user-img-${Date.now()}`,
          role: 'user',
          text: `Inspect uploaded terminal capture: ${label}`,
          timestamp: formatUtcClock(),
          imageDataUrl: dataUrl,
          wasBargeIn: interruptedNow,
        },
      ]);
      setIsThinking(true);

      try {
        const res = await fetch('/api/copilot/analyze-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            ticketConfirmed: ticketRef.current.status === 'CONFIRMED',
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Image inspection failed (${res.status})`);
        }

        applyMetrics(data.metrics);

        const assistantMessage: TranscriptMessage = {
          id: `assistant-img-${Date.now()}`,
          role: 'assistant',
          text: data.spokenReply,
          timestamp: formatUtcClock(),
          modelUsed: `${data.modelUsed} · Vision`,
          latencyMs: data.metrics?.latencyMs,
          tokens: data.metrics?.totalTokens,
          extractedSignals: data.extractedSignals,
        };

        setMessages((prev) => [...prev, assistantMessage]);
        voiceBridge.speakText(data.spokenReply);
      } catch (err: unknown) {
        const errText =
          err instanceof Error ? err.message : 'Image inspection failed.';
        setMessages((prev) => [
          ...prev,
          {
            id: `error-img-${Date.now()}`,
            role: 'assistant',
            text: `Vision analysis error: ${errText}`,
            timestamp: formatUtcClock(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [applyMetrics, voiceBridge]
  );

  const handleAnalyzeSyntheticTerminal = useCallback(() => {
    const dataUrl = createSyntheticTerminalCapture();
    if (!dataUrl) return;
    void handleAnalyzeImage(
      dataUrl,
      'image/png',
      'synthetic_payroll_batch_17_console.png'
    );
  }, [handleAnalyzeImage]);

  const handleConfirmTicketButton = useCallback(() => {
    if (ticketRef.current.status === 'CONFIRMED') return;
    voiceBridge.stopSpeaking(false);
    confirmTicketState('Operator Button Confirmation');
    const confirmReply = `Confirmed. P2 incident ticket ${INITIAL_DRAFT_TICKET.ticketId} is now unlocked and logged with your operator approval. Proceed to quarantine Record #1042 GROSS_COMP and rerun PAYROLL_BATCH_17.`;

    setMessages((prev) => [
      ...prev,
      {
        id: `confirm-btn-${Date.now()}`,
        role: 'assistant',
        text: confirmReply,
        timestamp: formatUtcClock(),
        ticketConfirmedEvent: INITIAL_DRAFT_TICKET.ticketId,
      },
    ]);
    voiceBridge.speakText(confirmReply);
  }, [confirmTicketState, voiceBridge]);

  const handleRefreshExecutiveUpdate = useCallback(async () => {
    setIsRefreshingBrief(true);
    try {
      const latestAssistant = [...messagesRef.current]
        .reverse()
        .find((m) => m.role === 'assistant')?.text;

      const res = await fetch('/api/copilot/executive-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketConfirmed: ticketRef.current.status === 'CONFIRMED',
          confirmedTicketId: ticketRef.current.ticketId,
          recentContext: latestAssistant,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to regenerate executive update.');
      }

      applyMetrics(data.metrics);
      if (data.subject && data.body) {
        setExecutiveUpdate({ subject: data.subject, body: data.body });
      }
    } catch (err: unknown) {
      const errText =
        err instanceof Error ? err.message : 'Unable to refresh update.';
      setMessages((prev) => [
        ...prev,
        {
          id: `brief-err-${Date.now()}`,
          role: 'assistant',
          text: `Executive update refresh error: ${errText}`,
          timestamp: formatUtcClock(),
        },
      ]);
    } finally {
      setIsRefreshingBrief(false);
    }
  }, [applyMetrics]);

  const handleResetDemo = useCallback(() => {
    voiceBridge.stopSpeaking(false);
    voiceBridge.stopListening();
    voiceBridge.clearSpeechError();
    sessionStartRef.current = Date.now();
    setMessages(createInitialMessages());
    setTicket(INITIAL_DRAFT_TICKET);
    setTelemetry(INITIAL_TELEMETRY);
    setExecutiveUpdate(DEFAULT_EXECUTIVE_UPDATE);
    setDeepThinking(false);
    setIsThinking(false);
  }, [voiceBridge]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B1120] text-slate-100">
      <TelemetryHeader
        telemetry={telemetry}
        ticketConfirmed={ticket.status === 'CONFIRMED'}
        voiceOutputEnabled={voiceBridge.voiceOutputEnabled}
        onToggleVoiceOutput={() => {
          const next = !voiceBridge.voiceOutputEnabled;
          if (!next) voiceBridge.stopSpeaking(false);
          voiceBridge.setVoiceOutputEnabled(next);
        }}
        onResetDemo={handleResetDemo}
      />

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-12 lg:p-6">
        {/* Left Panel: Telemetry & Grounded RAG Context */}
        <div className="lg:col-span-3">
          <TelemetryRagPanel ticketConfirmed={ticket.status === 'CONFIRMED'} />
        </div>

        {/* Center Panel: Live War-Room Voice Bridge (Primary Focal Anchor) */}
        <div className="lg:col-span-5">
          <VoiceWarRoomPanel
            messages={messages}
            voiceMode={voiceBridge.voiceMode}
            isTranscribing={voiceBridge.isTranscribing}
            recordingSeconds={voiceBridge.recordingSeconds}
            isThinking={isThinking}
            interimTranscript={voiceBridge.interimTranscript}
            speechError={voiceBridge.speechError}
            speechPulse={voiceBridge.speechPulse}
            deepThinking={deepThinking}
            ticketConfirmed={ticket.status === 'CONFIRMED'}
            onToggleDeepThinking={setDeepThinking}
            onStartSpeak={() => {
              voiceBridge.stopSpeaking(false);
              void voiceBridge.startListening(false);
            }}
            onStopSpeak={voiceBridge.stopListening}
            onBargeIn={() => {
              voiceBridge.triggerBargeIn();
            }}
            onSendQuery={(text) => {
              void sendCopilotQuery(text, false);
            }}
            onAnalyzeImage={(dataUrl, mimeType, label) => {
              void handleAnalyzeImage(dataUrl, mimeType, label);
            }}
            onAnalyzeSyntheticTerminal={handleAnalyzeSyntheticTerminal}
            onReplayAudio={(text) => voiceBridge.speakText(text)}
          />
        </div>

        {/* Right Panel: Human-Confirmed Governance & Executive Update */}
        <div className="lg:col-span-4">
          <GovernancePanel
            ticket={ticket}
            executiveUpdate={executiveUpdate}
            isRefreshingBrief={isRefreshingBrief}
            onConfirmTicketButton={handleConfirmTicketButton}
            onRefreshExecutiveUpdate={() => {
              void handleRefreshExecutiveUpdate();
            }}
          />
        </div>
      </main>
    </div>
  );
}
