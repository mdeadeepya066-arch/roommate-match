import { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageCode } from '../types';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
  length: number;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

export interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type ContinuousSpeechState = 'idle' | 'listening' | 'paused' | 'error';

export function joinTranscriptParts(base: string, addition: string): string {
  const b = base.trim();
  const a = addition.trim();
  if (!b) return a;
  if (!a) return b;
  if (b.endsWith(a)) return b;
  return `${b} ${a}`;
}

export function cleanTextForSpeech(raw: string, _lang: LanguageCode = 'en-IN'): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[#*_`~]/g, '')
    .replace(/₹\s*(\d[\d,]*)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findCompatibleVoice(
  voices: SpeechSynthesisVoice[],
  _lang: LanguageCode = 'en-IN'
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
    voices.find((v) => /india/i.test(v.name) && /en/i.test(v.lang)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    voices.find((v) => /english/i.test(v.name)) ||
    null
  );
}

export function getUnavailableVoiceMessage(_lang: LanguageCode = 'en-IN'): string {
  return 'Voice playback is unavailable in this browser. Your response is displayed in text below.';
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function useContinuousSpeech(language: LanguageCode = 'en-IN') {
  const [speechState, setSpeechState] = useState<ContinuousSpeechState>('idle');
  const [transcript, setTranscriptState] = useState('');
  const [interimText, setInterimText] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stateRef = useRef<ContinuousSpeechState>('idle');
  const langRef = useRef<LanguageCode>(language);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const committedTextRef = useRef('');
  const sessionFinalsRef = useRef('');
  const interimRef = useRef('');
  const sessionIdRef = useRef(0);

  const isSupported = isSpeechRecognitionSupported();

  const updateState = useCallback((next: ContinuousSpeechState) => {
    stateRef.current = next;
    setSpeechState(next);
  }, []);

  useEffect(() => {
    langRef.current = language;
  }, [language]);

  useEffect(() => {
    if (speechState !== 'listening') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [speechState]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const teardownInstance = useCallback(() => {
    sessionIdRef.current += 1;
    clearRestartTimer();
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
  }, [clearRestartTimer]);

  const commitSessionFinals = useCallback(() => {
    if (sessionFinalsRef.current.trim()) {
      committedTextRef.current = joinTranscriptParts(
        committedTextRef.current,
        sessionFinalsRef.current
      );
      sessionFinalsRef.current = '';
    }
  }, []);

  const spawnSession = useCallback(() => {
    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      updateState('error');
      setErrorMessage(
        'Speech recognition is unavailable in this browser. You can still type your message below.'
      );
      return;
    }

    teardownInstance();
    const activeSessionId = sessionIdRef.current;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = langRef.current || 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      sessionFinalsRef.current = '';

      recognition.onstart = () => {
        if (sessionIdRef.current !== activeSessionId) return;
        if (stateRef.current === 'listening') {
          setErrorMessage(null);
        }
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (sessionIdRef.current !== activeSessionId) return;
        let sessionFinal = '';
        let sessionInterim = '';

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const piece = res[0]?.transcript || '';
          if (res.isFinal) {
            sessionFinal = joinTranscriptParts(sessionFinal, piece);
          } else {
            sessionInterim = joinTranscriptParts(sessionInterim, piece);
          }
        }

        sessionFinalsRef.current = sessionFinal;
        interimRef.current = sessionInterim;
        const combined = joinTranscriptParts(committedTextRef.current, sessionFinal);
        setTranscriptState(combined);
        setInterimText(sessionInterim);
      };

      recognition.onerror = (event: { error: string }) => {
        if (sessionIdRef.current !== activeSessionId) return;
        const err = event.error;

        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
          teardownInstance();
          updateState('error');
          interimRef.current = '';
          setInterimText('');
          setErrorMessage(
            err === 'not-allowed' || err === 'service-not-allowed'
              ? 'Microphone access was denied. Please enable microphone permission in your browser settings or type below.'
              : 'No microphone was detected. Please connect a microphone or type your message below.'
          );
          return;
        }

        // Ignore natural pauses or temporary aborts so recording continues seamlessly
        if (err === 'no-speech' || err === 'aborted') {
          return;
        }

        if (stateRef.current === 'listening') {
          setErrorMessage('Temporary audio interruption — keeping microphone active...');
        }
      };

      recognition.onend = () => {
        if (sessionIdRef.current !== activeSessionId) return;
        commitSessionFinals();
        interimRef.current = '';
        setInterimText('');

        if (stateRef.current === 'listening') {
          restartTimerRef.current = window.setTimeout(() => {
            if (stateRef.current === 'listening' && sessionIdRef.current === activeSessionId) {
              spawnSession();
            }
          }, 120);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      updateState('error');
      setErrorMessage(
        'Could not start speech recognition. Please check microphone permissions or type below.'
      );
    }
  }, [commitSessionFinals, teardownInstance, updateState]);

  const start = useCallback(
    (seedTranscript = '') => {
      setErrorMessage(null);
      if (!isSupported) {
        updateState('error');
        setErrorMessage(
          'Speech recognition is not supported in this browser. Type your message or command below.'
        );
        return false;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      committedTextRef.current = seedTranscript.trim();
      sessionFinalsRef.current = '';
      interimRef.current = '';
      setTranscriptState(seedTranscript.trim());
      setInterimText('');
      setElapsedSeconds(0);
      updateState('listening');
      spawnSession();
      return true;
    },
    [isSupported, spawnSession, updateState]
  );

  const pause = useCallback(() => {
    if (stateRef.current !== 'listening') return;
    updateState('paused');
    commitSessionFinals();
    interimRef.current = '';
    setInterimText('');
    teardownInstance();
  }, [commitSessionFinals, teardownInstance, updateState]);

  const resume = useCallback(() => {
    if (stateRef.current !== 'paused') return;
    setErrorMessage(null);
    updateState('listening');
    spawnSession();
  }, [spawnSession, updateState]);

  const finish = useCallback((): string => {
    commitSessionFinals();
    const combined = joinTranscriptParts(committedTextRef.current, interimRef.current).trim();
    teardownInstance();
    interimRef.current = '';
    setInterimText('');
    setTranscriptState(combined);
    updateState('idle');
    return combined;
  }, [commitSessionFinals, teardownInstance, updateState]);

  const cancel = useCallback(() => {
    teardownInstance();
    committedTextRef.current = '';
    sessionFinalsRef.current = '';
    interimRef.current = '';
    setInterimText('');
    setElapsedSeconds(0);
    setErrorMessage(null);
    updateState('idle');
  }, [teardownInstance, updateState]);

  const setTranscript = useCallback((nextText: string) => {
    committedTextRef.current = nextText;
    setTranscriptState(nextText);
  }, []);

  useEffect(() => {
    return () => {
      stateRef.current = 'idle';
      teardownInstance();
    };
  }, [teardownInstance]);

  return {
    speechState,
    transcript,
    interimText,
    elapsedSeconds,
    errorMessage,
    isSupported,
    start,
    pause,
    resume,
    finish,
    cancel,
    setTranscript,
    setErrorMessage,
  };
}

export function useSpeechSynthesis() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingText, setSpeakingText] = useState<string>('');
  const [lastSpoken, setLastSpoken] = useState<{ text: string; lang: LanguageCode } | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const utteranceIdRef = useRef(0);
  const speakTimerRef = useRef<number | null>(null);

  const isSupported = isSpeechSynthesisSupported();

  const clearSpeakTimer = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      clearSpeakTimer();
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [clearSpeakTimer, isSupported]);

  const clearVoiceNotice = useCallback(() => {
    setVoiceNotice(null);
  }, []);

  const stop = useCallback(() => {
    utteranceIdRef.current += 1;
    clearSpeakTimer();
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingText('');
  }, [clearSpeakTimer, isSupported]);

  const speak = useCallback(
    (rawText: string, _lang: LanguageCode = 'en-IN') => {
      const cleaned = cleanTextForSpeech(rawText, 'en-IN');
      if (!cleaned) return false;

      setLastSpoken({ text: rawText, lang: 'en-IN' });

      if (!isSupported) {
        setIsSpeaking(false);
        setSpeakingText('');
        setVoiceNotice(getUnavailableVoiceMessage('en-IN'));
        return false;
      }

      const freshVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
      if (freshVoices.length > 0 && voices.length === 0) {
        setVoices(freshVoices);
      }

      const matchedVoice = findCompatibleVoice(freshVoices, 'en-IN');

      setVoiceNotice(null);
      utteranceIdRef.current += 1;
      const currentId = utteranceIdRef.current;
      clearSpeakTimer();

      const dispatchUtterance = () => {
        if (utteranceIdRef.current !== currentId) return;
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = matchedVoice?.lang || 'en-IN';
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        utterance.onstart = () => {
          if (utteranceIdRef.current !== currentId) return;
          setIsSpeaking(true);
          setSpeakingText(rawText);
        };

        utterance.onend = () => {
          if (utteranceIdRef.current !== currentId) return;
          setIsSpeaking(false);
          setSpeakingText('');
        };

        utterance.onerror = () => {
          if (utteranceIdRef.current !== currentId) return;
          setIsSpeaking(false);
          setSpeakingText('');
        };

        setIsSpeaking(true);
        setSpeakingText(rawText);
        window.speechSynthesis.speak(utterance);
      };

      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        speakTimerRef.current = window.setTimeout(dispatchUtterance, 35);
      } else {
        dispatchUtterance();
      }
      return true;
    },
    [clearSpeakTimer, isSupported, voices]
  );

  const replay = useCallback(() => {
    if (!lastSpoken) return false;
    return speak(lastSpoken.text, 'en-IN');
  }, [lastSpoken, speak]);

  return {
    isSupported,
    isSpeaking,
    speakingText,
    lastSpoken,
    voices,
    voiceNotice,
    clearVoiceNotice,
    speak,
    stop,
    replay,
  };
}
