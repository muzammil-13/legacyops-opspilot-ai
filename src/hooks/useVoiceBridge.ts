import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export type VoiceMode = 'idle' | 'listening' | 'speaking';

interface UseVoiceBridgeOptions {
  onFinalTranscript: (transcript: string, wasBargeIn: boolean) => void;
  onSpeechInterrupted?: () => void;
}

export function useVoiceBridge({
  onFinalTranscript,
  onSpeechInterrupted,
}: UseVoiceBridgeOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [speechPulse, setSpeechPulse] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isSpeakingRef = useRef(false);
  const bargeInActiveRef = useRef(false);
  const finalizedRef = useRef(false);
  const latestTranscriptRef = useRef('');
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const onSpeechInterruptedRef = useRef(onSpeechInterrupted);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onSpeechInterruptedRef.current = onSpeechInterrupted;
  }, [onSpeechInterrupted]);

  const sttSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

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
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (isBargeIn = false) => {
      setSpeechError(null);

      if (!sttSupported) {
        setSpeechError(
          'Browser SpeechRecognition is unavailable here. Use the sample prompt chips or type below to test the full flow.'
        );
        return false;
      }

      const RecognitionCtor =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!RecognitionCtor) return false;

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
      }

      bargeInActiveRef.current = isBargeIn;
      finalizedRef.current = false;
      latestTranscriptRef.current = '';
      setInterimTranscript('');

      const recognition = new RecognitionCtor();
      recognition.lang = 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechPulse(0.65);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interimChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        const combined = (finalChunk || interimChunk).trim();
        latestTranscriptRef.current = combined;
        setInterimTranscript(combined);
        setSpeechPulse(Math.min(1, 0.45 + (combined.length % 12) * 0.05));

        if (finalChunk.trim() && !finalizedRef.current) {
          finalizedRef.current = true;
          const wasBargeIn = bargeInActiveRef.current;
          bargeInActiveRef.current = false;
          setInterimTranscript('');
          setIsListening(false);
          onFinalTranscriptRef.current(finalChunk.trim(), wasBargeIn);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        setInterimTranscript('');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechError(
            'Microphone access was blocked. Allow microphone access or use the quick sample voice chips below.'
          );
        } else if (event.error === 'no-speech') {
          setSpeechError('No speech detected. Click Speak to Copilot and try again.');
        } else if (event.error !== 'aborted') {
          setSpeechError(`Voice capture error (${event.error}). You can also use the prompt chips below.`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setSpeechPulse(0);
        if (!finalizedRef.current && latestTranscriptRef.current.trim()) {
          finalizedRef.current = true;
          const captured = latestTranscriptRef.current.trim();
          const wasBargeIn = bargeInActiveRef.current;
          bargeInActiveRef.current = false;
          setInterimTranscript('');
          onFinalTranscriptRef.current(captured, wasBargeIn);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        return true;
      } catch {
        setSpeechError('Could not start microphone capture. Try clicking again or use a prompt chip.');
        setIsListening(false);
        return false;
      }
    },
    [sttSupported]
  );

  // Primary hackathon feature: Live Mid-Sentence Barge-In
  const triggerBargeIn = useCallback(() => {
    stopSpeaking(true);
    return startListening(true);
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
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const voiceMode: VoiceMode = isListening
    ? 'listening'
    : isSpeaking
      ? 'speaking'
      : 'idle';

  return {
    voiceMode,
    isListening,
    isSpeaking,
    interimTranscript,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    sttSupported,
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
