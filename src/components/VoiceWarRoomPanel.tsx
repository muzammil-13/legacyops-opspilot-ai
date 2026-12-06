import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Brain,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Send,
  Terminal,
  Volume2,
  Zap,
} from 'lucide-react';
import { SAMPLE_VOICE_PROMPTS } from '../data/incidentContext';
import type { VoiceMode } from '../hooks/useVoiceBridge';
import { VoiceWaveform } from './VoiceWaveform';

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  wasBargeIn?: boolean;
  wasInterrupted?: boolean;
  modelUsed?: string;
  latencyMs?: number;
  tokens?: number;
  reasoningSummary?: string;
  imageDataUrl?: string;
  extractedSignals?: string[];
  ticketConfirmedEvent?: string;
}

interface VoiceWarRoomPanelProps {
  messages: TranscriptMessage[];
  voiceMode: VoiceMode;
  isTranscribing: boolean;
  recordingSeconds: number;
  isThinking: boolean;
  interimTranscript: string;
  speechError: string | null;
  speechPulse: number;
  deepThinking: boolean;
  ticketConfirmed: boolean;
  onToggleDeepThinking: (enabled: boolean) => void;
  onStartSpeak: () => void;
  onStopSpeak: () => void;
  onBargeIn: () => void;
  onSendQuery: (text: string) => void;
  onAnalyzeImage: (dataUrl: string, mimeType: string, label: string) => void;
  onAnalyzeSyntheticTerminal: () => void;
  onReplayAudio: (text: string) => void;
}

export function VoiceWarRoomPanel({
  messages,
  voiceMode,
  isTranscribing,
  recordingSeconds,
  isThinking,
  interimTranscript,
  speechError,
  speechPulse,
  deepThinking,
  ticketConfirmed,
  onToggleDeepThinking,
  onStartSpeak,
  onStopSpeak,
  onBargeIn,
  onSendQuery,
  onAnalyzeImage,
  onAnalyzeSyntheticTerminal,
  onReplayAudio,
}: VoiceWarRoomPanelProps) {
  const [inputValue, setInputValue] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, interimTranscript]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isThinking) return;
    setInputValue('');
    onSendQuery(trimmed);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAnalyzeImage(reader.result, file.type || 'image/png', file.name);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const statusLabel =
    voiceMode === 'listening'
      ? `Listening to microphone (${recordingSeconds}s) — speak now`
      : isTranscribing
        ? 'Transcribing operator voice via Gemini'
        : voiceMode === 'speaking'
          ? 'Copilot speaking — Barge-In armed'
          : isThinking
            ? deepThinking
              ? 'Deep reasoning active (High Thinking)'
              : 'Querying grounded runbook via Gemini'
            : 'War-Room voice bridge ready';

  return (
    <section className="flex min-h-[640px] flex-col rounded-xl border border-slate-800 bg-[#111827] lg:h-[calc(100vh-164px)] lg:min-h-[680px]">
      {/* Panel Header + Reasoning Mode Segmented Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 px-5 py-3.5">
        <div>
          <h1 className="text-sm font-semibold text-slate-50">
            Live War-Room Voice Bridge
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">{statusLabel}</p>
        </div>

        <div
          className="inline-flex items-center rounded-lg border border-slate-800 bg-[#0B1120] p-1"
          role="group"
          aria-label="Model reasoning speed mode"
        >
          <button
            type="button"
            onClick={() => onToggleDeepThinking(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              !deepThinking
                ? 'bg-slate-800 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Fast Voice
          </button>
          <button
            type="button"
            onClick={() => onToggleDeepThinking(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              deepThinking
                ? 'bg-slate-800 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Brain className="h-3.5 w-3.5" aria-hidden="true" />
            <span>High Thinking</span>
          </button>
        </div>
      </div>

      {/* Live Voice Visualizer & Barge-In Control Deck */}
      <div className="border-b border-slate-800/90 bg-[#0D1424] px-5 py-4">
        <VoiceWaveform
          voiceMode={voiceMode}
          isThinking={isThinking || isTranscribing}
          speechPulse={speechPulse}
        />

        {interimTranscript && (
          <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            <div>
              <span className="font-medium text-sky-400">
                {isTranscribing ? 'Voice Transcription: ' : 'Live Mic Active: '}
              </span>
              {interimTranscript}
            </div>
            {voiceMode === 'listening' && (
              <span className="font-mono text-[11px] text-sky-300 tabular-nums shrink-0">
                0:{String(recordingSeconds).padStart(2, '0')}
              </span>
            )}
          </div>
        )}

        {/* Primary Voice Controls: Speak + Mid-Sentence Barge-In */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          {voiceMode === 'listening' ? (
            <button
              type="button"
              onClick={onStopSpeak}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-sky-500 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 whitespace-nowrap shrink-0"
            >
              <MicOff className="h-4 w-4" aria-hidden="true" />
              <span>Stop &amp; Send Voice</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartSpeak}
              disabled={isThinking || isTranscribing}
              className={`inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                voiceMode === 'speaking'
                  ? 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>{isTranscribing ? 'Transcribing...' : 'Speak to Copilot'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBargeIn}
            className={`inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 ${
              voiceMode === 'speaking'
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 ring-2 ring-amber-400/50'
                : 'border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            <span>Interrupt &amp; Speak (Barge-In)</span>
          </button>
        </div>

        {/* Sample Voice Prompt Chips for Evaluators Without Microphone */}
        <div className="mt-4">
          <p className="mb-2 text-center text-[11px] font-medium text-slate-400">
            Quick-test voice prompts (clicking mid-speech triggers live barge-in)
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SAMPLE_VOICE_PROMPTS.map((promptText) => {
              const isConfirmChip = promptText.toLowerCase().includes('submit');
              return (
                <button
                  key={promptText}
                  type="button"
                  disabled={isThinking || (isConfirmChip && ticketConfirmed)}
                  onClick={() => onSendQuery(promptText)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-40 ${
                    isConfirmChip
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                      : 'border-slate-700/90 bg-slate-900/90 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
                  }`}
                >
                  &ldquo;{promptText}&rdquo;
                </button>
              );
            })}
          </div>
        </div>

        {speechError && (
          <p className="mt-3 text-center text-xs text-amber-300" role="status">
            {speechError}
          </p>
        )}
      </div>

      {/* Scrollable Conversation Transcript */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <article
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
                <span className="font-medium text-slate-300">
                  {isUser ? 'Incident Operator' : 'OpsPilot AI'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{msg.timestamp}</span>
                {msg.wasBargeIn && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-amber-400">
                      Barge-In Interruption
                    </span>
                  </>
                )}
                {msg.wasInterrupted && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-amber-400">
                      Speech Interrupted Mid-Sentence
                    </span>
                  </>
                )}
              </div>

              <div
                className={`max-w-[92%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-sky-500/15 text-slate-100 border border-sky-500/25'
                    : 'bg-[#0B1120] text-slate-100 border border-slate-800'
                }`}
              >
                {msg.imageDataUrl && (
                  <div className="mb-3 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950">
                    <img
                      src={msg.imageDataUrl}
                      alt="Uploaded incident log screenshot"
                      referrerPolicy="no-referrer"
                      className="max-h-48 w-full object-contain"
                    />
                  </div>
                )}

                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.extractedSignals && msg.extractedSignals.length > 0 && (
                  <div className="mt-3 border-t border-slate-800 pt-2.5">
                    <p className="text-[11px] font-semibold text-sky-400">
                      Visual Inspection Findings
                    </p>
                    <ul className="mt-1 space-y-1 text-xs text-slate-300">
                      {msg.extractedSignals.map((signal, idx) => (
                        <li key={idx} className="font-mono text-[11px]">
                          - {signal}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {msg.reasoningSummary && (
                  <div className="mt-3 border-t border-slate-800 pt-2.5 text-xs text-slate-300">
                    <span className="font-semibold text-amber-300">
                      Root-Cause Synthesis:{' '}
                    </span>
                    {msg.reasoningSummary}
                  </div>
                )}

                {msg.ticketConfirmedEvent && (
                  <div className="mt-3 border-t border-emerald-500/25 pt-2.5 text-xs font-medium text-emerald-400">
                    Governance Gate Released — Ticket {msg.ticketConfirmedEvent} confirmed and logged.
                  </div>
                )}
              </div>

              {!isUser && (msg.modelUsed || msg.latencyMs !== undefined) && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                  {msg.modelUsed && <span>{msg.modelUsed}</span>}
                  {msg.latencyMs !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.latencyMs} ms</span>
                    </>
                  )}
                  {msg.tokens !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.tokens} tok</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onReplayAudio(msg.text)}
                    className="inline-flex items-center gap-1 font-sans text-slate-400 transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:underline"
                  >
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    <span>Speak again</span>
                  </button>
                </div>
              )}
            </article>
          );
        })}

        {isThinking && (
          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
            <span>
              {deepThinking
                ? 'Running high-thinking root-cause analysis...'
                : 'Synthesizing grounded voice answer...'}
            </span>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Multimodal Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-800/90 bg-[#0D1424] px-4 py-3"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload terminal or error screenshot"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isThinking}
            onClick={() => fileInputRef.current?.click()}
            title="Upload log or terminal screenshot for Gemini visual analysis"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span className="hidden sm:inline">Upload Log</span>
          </button>

          <button
            type="button"
            disabled={isThinking}
            onClick={onAnalyzeSyntheticTerminal}
            title="Inspect synthetic batch terminal capture with Gemini Vision"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Terminal className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="hidden xl:inline">Scan Capture</span>
          </button>

          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask OpsPilot or type 'Yes, submit the P2 ticket now'..."
            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-[#0B1120] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />

          <button
            type="submit"
            disabled={isThinking || !inputValue.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-sky-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
