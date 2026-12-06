import { useEffect, useState } from 'react';
import type { VoiceMode } from '../hooks/useVoiceBridge';

interface VoiceWaveformProps {
  voiceMode: VoiceMode;
  isThinking: boolean;
  speechPulse: number;
}

const BAR_COUNT = 32;

export function VoiceWaveform({
  voiceMode,
  isThinking,
  speechPulse,
}: VoiceWaveformProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const isActive = voiceMode !== 'idle' || isThinking;
    if (!isActive) return;

    let frameId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      setPhase((prev) => prev + dt * (voiceMode === 'speaking' ? 7.5 : voiceMode === 'listening' ? 6.0 : 3.2));
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [voiceMode, isThinking]);

  const barColorClass =
    voiceMode === 'listening'
      ? 'bg-sky-400'
      : voiceMode === 'speaking'
        ? 'bg-emerald-400'
        : isThinking
          ? 'bg-amber-400'
          : 'bg-slate-700';

  return (
    <div
      className="flex h-16 w-full items-center justify-center gap-1 px-2"
      role="img"
      aria-label={
        voiceMode === 'listening'
          ? 'Microphone active waveform'
          : voiceMode === 'speaking'
            ? 'Copilot speaking waveform'
            : isThinking
              ? 'Copilot analyzing waveform'
              : 'Voice bridge idle waveform'
      }
    >
      {Array.from({ length: BAR_COUNT }).map((_, index) => {
        const centerDist = Math.abs(index - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
        const envelope = 1 - centerDist * 0.65;

        let scaleY = 0.14;
        if (voiceMode === 'listening') {
          const wave = Math.abs(Math.sin(phase + index * 0.48)) * 0.65 + Math.abs(Math.cos(phase * 0.8 - index * 0.25)) * 0.35;
          const liveGain = 0.12 + speechPulse * 0.88;
          scaleY = Math.max(0.14, Math.min(1, envelope * liveGain * (0.45 + wave * 0.65)));
        } else if (voiceMode === 'speaking') {
          const wave = Math.abs(Math.sin(phase * 1.15 + index * 0.36)) * 0.65 + Math.abs(Math.sin(phase * 0.6 - index * 0.52)) * 0.35;
          scaleY = Math.max(0.2, envelope * (0.3 + wave * (0.52 + speechPulse * 0.4)));
        } else if (isThinking) {
          const wave = (Math.sin(phase + index * 0.35) + 1) * 0.5;
          scaleY = Math.max(0.16, envelope * (0.22 + wave * 0.34));
        } else {
          scaleY = 0.12 + envelope * 0.08;
        }

        return (
          <span
            key={index}
            className={`h-12 w-1 rounded-full transition-colors duration-150 ${barColorClass}`}
            style={{
              transform: `scaleY(${scaleY.toFixed(3)})`,
            }}
          />
        );
      })}
    </div>
  );
}
