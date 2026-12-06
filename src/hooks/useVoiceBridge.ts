import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceMode = 'idle' | 'listening' | 'speaking';

export interface TranscribeMetrics {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
}

interface UseVoiceBridgeOptions {
  onFinalTranscript: (
    transcript: string,
    wasBargeIn: boolean,
    transcribeMetrics?: TranscribeMetrics
  ) => void;
  onSpeechInterrupted?: () => void;
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio clip.'));
      }
    };
    reader.onerror = () => reject(new Error('Audio file read error.'));
    reader.readAsDataURL(blob);
  });
}

export function useVoiceBridge({
  onFinalTranscript,
  onSpeechInterrupted,
}: UseVoiceBridgeOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [speechPulse, setSpeechPulse] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const bargeInActiveRef = useRef(false);
  const speechDetectedRef = useRef(false);
  const speechStartTimeRef = useRef(0);
  const lastVoiceTimeRef = useRef(0);
  const recordStartTimeRef = useRef(0);

  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const onSpeechInterruptedRef = useRef(onSpeechInterrupted);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onSpeechInterruptedRef.current = onSpeechInterrupted;
  }, [onSpeechInterrupted]);

  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const cleanupAudioResources = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    isListeningRef.current = false;
    setIsListening(false);
    setRecordingSeconds(0);
    setSpeechPulse(0);
  }, []);

  const stopSpeaking = useCallback((markInterrupted = false) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const wasSpeaking = isSpeakingRef.current;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setSpeechPulse(0);
    if (markInterrupted && wasSpeaking) {
      onSpeechInterruptedRef.current?.();
    }
    return wasSpeaking;
  }, []);

  const stopListening = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupAudioResources();
      }
    } else {
      cleanupAudioResources();
    }
  }, [cleanupAudioResources]);

  const transcribeRecordedAudio = useCallback(
    async (audioBlob: Blob, mimeType: string, wasBargeIn: boolean) => {
      if (audioBlob.size < 600) {
        setSpeechError(
          'Audio clip was too short. Hold and speak a full sentence, then pause or click Stop & Send.'
        );
        return;
      }

      setIsTranscribing(true);
      setInterimTranscript('Transcribing your voice via Gemini...');

      try {
        const audioBase64 = await blobToBase64(audioBlob);
        const res = await fetch('/api/copilot/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: mimeType || audioBlob.type || 'audio/webm',
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Transcription failed (${res.status})`);
        }

        const transcript = (data.transcript ?? '').trim();
        if (!transcript) {
          setSpeechError(
            'Could not detect clear speech in that recording. Please speak closer to your microphone or click a sample prompt.'
          );
          return;
        }

        onFinalTranscriptRef.current(transcript, wasBargeIn, data.metrics);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to transcribe microphone audio.';
        setSpeechError(`Voice transcription error: ${message}`);
      } finally {
        setIsTranscribing(false);
        setInterimTranscript('');
      }
    },
    []
  );

  const startListening = useCallback(
    async (isBargeIn = false) => {
      setSpeechError(null);

      if (isListeningRef.current) {
        stopListening();
        return true;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setSpeechError(
          'Microphone recording is unavailable in this browser context. Use the quick sample voice chips or type below.'
        );
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        mediaStreamRef.current = stream;
        bargeInActiveRef.current = isBargeIn;
        chunksRef.current = [];
        speechDetectedRef.current = false;
        speechStartTimeRef.current = 0;
        const now = performance.now();
        recordStartTimeRef.current = now;
        lastVoiceTimeRef.current = now;

        const chosenMime = pickSupportedAudioMimeType();
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const capturedChunks = [...chunksRef.current];
          const wasBargeIn = bargeInActiveRef.current;
          const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
          chunksRef.current = [];
          bargeInActiveRef.current = false;
          mediaRecorderRef.current = null;
          cleanupAudioResources();

          if (capturedChunks.length > 0) {
            const blob = new Blob(capturedChunks, { type: mimeType });
            void transcribeRecordedAudio(blob, mimeType, wasBargeIn);
          }
        };

        recorder.onerror = () => {
          cleanupAudioResources();
          setSpeechError(
            'Microphone capture encountered an error. Please try again or use a sample prompt chip.'
          );
        };

        // Real-time Web Audio AnalyserNode for live mic waveform + auto-silence end detection
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;

        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.fftSize);

          const monitorAudio = () => {
            if (!isListeningRef.current) return;

            analyser.getByteTimeDomainData(dataArray);
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              const normalized = (dataArray[i] - 128) / 128;
              sumSquares += normalized * normalized;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            const scaledLevel = Math.min(1, rms * 6.5);
            setSpeechPulse(scaledLevel);

            const currentTime = performance.now();
            const elapsedMs = currentTime - recordStartTimeRef.current;

            if (rms > 0.022) {
              if (!speechStartTimeRef.current) {
                speechStartTimeRef.current = currentTime;
              } else if (currentTime - speechStartTimeRef.current > 220) {
                speechDetectedRef.current = true;
              }
              lastVoiceTimeRef.current = currentTime;
            }

            const silenceDurationMs = currentTime - lastVoiceTimeRef.current;
            const shouldAutoStopSilence =
              speechDetectedRef.current &&
              elapsedMs > 1200 &&
              silenceDurationMs > 1650;
            const reachedMaxCap = elapsedMs > 20000;

            if (shouldAutoStopSilence || reachedMaxCap) {
              stopListening();
              return;
            }

            rafRef.current = requestAnimationFrame(monitorAudio);
          };

          isListeningRef.current = true;
          setIsListening(true);
          setInterimTranscript(
            isBargeIn
              ? 'Barge-in active — speak now (auto-sends on pause or click Stop & Send)'
              : 'Microphone live — speak now (auto-sends on pause or click Stop & Send)'
          );
          rafRef.current = requestAnimationFrame(monitorAudio);
        } else {
          isListeningRef.current = true;
          setIsListening(true);
          setInterimTranscript('Microphone live — click Stop & Send when finished');
        }

        timerIntervalRef.current = window.setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);

        recorder.start(250);
        return true;
      } catch (err: unknown) {
        cleanupAudioResources();
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setSpeechError(
            'Microphone permission was denied. Allow microphone access in your browser bar (or iframe permissions) and try again.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setSpeechError(
            'No microphone device was found. Connect a microphone or use the quick sample voice chips below.'
          );
        } else {
          setSpeechError(
            'Could not access microphone. Check browser mic permissions or use the quick sample voice chips below.'
          );
        }
        return false;
      }
    },
    [cleanupAudioResources, stopListening, transcribeRecordedAudio]
  );

  // Live Mid-Sentence Barge-In: immediately halts TTS mid-word and opens real mic recording
  const triggerBargeIn = useCallback(() => {
    stopSpeaking(true);
    void startListening(true);
  }, [startListening, stopSpeaking]);

  const speakText = useCallback(
    (text: string) => {
      if (!ttsSupported || !voiceOutputEnabled || !text.trim()) {
        return;
      }

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 1.03;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find(
          (v) =>
            v.lang.startsWith('en') &&
            (v.name.includes('Google US English') ||
              v.name.includes('Samantha') ||
              v.name.includes('Natural') ||
              v.name.includes('Neural'))
        ) || voices.find((v) => v.lang.startsWith('en-US'));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
        setSpeechPulse(0.75);
      };

      utterance.onboundary = () => {
        setSpeechPulse(0.5 + Math.random() * 0.5);
      };

      utterance.onend = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setSpeechPulse(0);
      };

      utterance.onerror = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setSpeechPulse(0);
      };

      isSpeakingRef.current = true;
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [ttsSupported, voiceOutputEnabled]
  );

  useEffect(() => {
    return () => {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.ondataavailable = null;
          recorder.onstop = null;
          recorder.stop();
        } catch {
          // Ignore unmount errors
        }
      }
      cleanupAudioResources();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioResources]);

  const voiceMode: VoiceMode = isListening
    ? 'listening'
    : isSpeaking
      ? 'speaking'
      : 'idle';

  return {
    voiceMode,
    isListening,
    isTranscribing,
    isSpeaking,
    recordingSeconds,
    interimTranscript,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    ttsSupported,
    voiceOutputEnabled,
    setVoiceOutputEnabled,
    speechPulse,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
    triggerBargeIn,
  };
}
