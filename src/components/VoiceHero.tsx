import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Pause,
  Play,
  Check,
  X,
  Search,
  Sparkles,
  RotateCcw,
  Volume2,
  AlertCircle,
  LogIn,
  LogOut,
  Cloud,
  Loader2,
  AudioLines,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  FoodPreference,
  FurnishingType,
  LanguageCode,
  ParsedVoiceQuery,
  SleepHabit,
  WorkRoutine,
} from '../types';
import {
  getCitiesForState,
  getCityAndStateForLocality,
  getLocalitiesForCity,
  getStateForCity,
  SUPPORTED_STATES,
  SupportedCity,
  SupportedState,
} from '../data/locations';
import { parseVoiceOrTextQuery, ENGLISH_SAMPLE_QUERIES, SAMPLE_VOICE_PROMPTS } from '../utils/voiceParser';
import { AudioWaveform } from './AudioWaveform';

interface VoiceHeroProps {
  onApplyParsedQuery: (parsed: ParsedVoiceQuery, source: 'voice' | 'manual') => void;
  activeParsedQuery: ParsedVoiceQuery | null;
  onClearParsedQuery: () => void;
  remainingFreeSearches: number;
  monthlyFreeLimit: number;
  isPlusPlan: boolean;
  onOpenPlans: () => void;
  voiceInputRef?: React.RefObject<HTMLTextAreaElement | null>;
  firebaseUser: FirebaseUser | null;
  isFirebaseAvailable: boolean;
  onSignInWithGoogle: () => void;
  onSignOut: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

interface SpeechRecognitionInstance {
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

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

type VoiceEngine = 'webspeech' | 'gemini-audio';
type VoiceUIState = 'idle' | 'listening' | 'paused' | 'transcribing' | 'error';

function joinTranscriptParts(base: string, addition: string): string {
  const b = base.trim();
  const a = addition.trim();
  if (!b) return a;
  if (!a) return b;
  if (b.endsWith(a)) return b;
  return `${b} ${a}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceHero: React.FC<VoiceHeroProps> = ({
  onApplyParsedQuery,
  activeParsedQuery,
  onClearParsedQuery,
  remainingFreeSearches,
  monthlyFreeLimit,
  isPlusPlan,
  onOpenPlans,
  voiceInputRef,
  firebaseUser,
  isFirebaseAvailable,
  onSignInWithGoogle,
  onSignOut,
}) => {
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>('webspeech');
  const language: LanguageCode = 'en-IN';
  const [transcript, setTranscript] = useState<string>(SAMPLE_VOICE_PROMPTS['en-IN'].text);
  const [interimText, setInterimText] = useState<string>('');
  const [voiceState, setVoiceState] = useState<VoiceUIState>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingVoiceCredit, setPendingVoiceCredit] = useState<boolean>(false);
  const [draftParsed, setDraftParsed] = useState<ParsedVoiceQuery | null>(() =>
    parseVoiceOrTextQuery(SAMPLE_VOICE_PROMPTS['en-IN'].text, 'en-IN')
  );

  // Refs avoid stale closures inside Web Speech API and MediaRecorder callbacks
  const voiceStateRef = useRef<VoiceUIState>('idle');
  const languageRef = useRef<LanguageCode>('en-IN');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const committedTextRef = useRef<string>('');
  const sessionFinalsRef = useRef<string>('');
  const preRecordingTranscriptRef = useRef<string>('');

  // MediaRecorder refs for Gemini Audio Transcribe mode
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);

  const speechApiSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const mediaRecorderSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const setVoiceStateSynced = (next: VoiceUIState) => {
    voiceStateRef.current = next;
    setVoiceState(next);
  };

  useEffect(() => {
    if (voiceState !== 'listening') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [voiceState]);

  const stopMediaTracks = () => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  };

  const clearRestartTimer = () => {
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      voiceStateRef.current = 'idle';
      clearRestartTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup
        }
      }
      stopMediaTracks();
    };
  }, []);

  const commitSessionFinals = () => {
    if (sessionFinalsRef.current.trim()) {
      committedTextRef.current = joinTranscriptParts(
        committedTextRef.current,
        sessionFinalsRef.current
      );
      sessionFinalsRef.current = '';
    }
  };

  const startWebSpeechSession = () => {
    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceStateSynced('error');
      setErrorMessage(
        'Web Speech API is unavailable in this browser. Switch to Audio Transcribe or use the unlimited manual text search below.'
      );
      return;
    }

    clearRestartTimer();

    try {
      const recognition = new SpeechCtor();
      recognition.lang = languageRef.current;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      sessionFinalsRef.current = '';

      recognition.onstart = () => {
        if (voiceStateRef.current === 'listening') {
          setErrorMessage(null);
        }
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let sessionFinal = '';
        let sessionInterim = '';

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const piece = result[0]?.transcript || '';
          if (result.isFinal) {
            sessionFinal = joinTranscriptParts(sessionFinal, piece);
          } else {
            sessionInterim = joinTranscriptParts(sessionInterim, piece);
          }
        }

        sessionFinalsRef.current = sessionFinal;
        const combinedFinal = joinTranscriptParts(committedTextRef.current, sessionFinal);
        setTranscript(combinedFinal);
        setInterimText(sessionInterim);

        const liveFull = joinTranscriptParts(combinedFinal, sessionInterim);
        if (liveFull.trim()) {
          setDraftParsed(parseVoiceOrTextQuery(liveFull, languageRef.current));
        }
      };

      recognition.onerror = (event: { error: string }) => {
        const err = event.error;
        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
          setVoiceStateSynced('error');
          setInterimText('');
          setPendingVoiceCredit(false);
          setErrorMessage(
            err === 'not-allowed'
              ? 'Microphone permission was denied. Allow mic access in browser settings or use unlimited manual text search below.'
              : 'No active microphone found. Use the manual text search below.'
          );
          return;
        }

        // Short pauses ('no-speech') or engine resets ('aborted') must NOT terminate active recording
        if (err === 'no-speech' || err === 'aborted') {
          return;
        }

        if (voiceStateRef.current === 'listening') {
          setErrorMessage('Speech stream hiccup — automatically keeping microphone active...');
        }
      };

      recognition.onend = () => {
        commitSessionFinals();
        setInterimText('');

        // Keep recognition alive across silences or browser buffer limits until Done/Pause/Cancel
        if (voiceStateRef.current === 'listening') {
          restartTimerRef.current = window.setTimeout(() => {
            if (voiceStateRef.current === 'listening') {
              startWebSpeechSession();
            }
          }, 120);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoiceStateSynced('error');
      setPendingVoiceCredit(false);
      setErrorMessage(
        'Could not start Web Speech recognition. Switch to Audio Transcribe or use manual text search.'
      );
    }
  };

  const startGeminiAudioRecorder = async () => {
    if (!mediaRecorderSupported) {
      setVoiceStateSynced('error');
      setErrorMessage('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (evt: BlobEvent) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
    } catch {
      stopMediaTracks();
      setVoiceStateSynced('error');
      setPendingVoiceCredit(false);
      setErrorMessage(
        'Microphone permission denied or unavailable for audio recording. Allow mic access or use text search.'
      );
    }
  };

  const handleStartRecording = async () => {
    setErrorMessage(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (!isPlusPlan && remainingFreeSearches <= 0) {
      setVoiceStateSynced('error');
      setErrorMessage(
        `You have used all ${monthlyFreeLimit} free voice searches this month. Manual text search remains unlimited, or upgrade to Vibe Plus.`
      );
      return;
    }

    preRecordingTranscriptRef.current = transcript;
    committedTextRef.current = '';
    sessionFinalsRef.current = '';
    setInterimText('');
    setElapsedSeconds(0);
    setPendingVoiceCredit(false);

    if (voiceEngine === 'webspeech') {
      if (!speechApiSupported) {
        setVoiceStateSynced('error');
        setErrorMessage(
          'Web Speech API is unavailable in this browser. Try Audio Transcribe (Gemini 3.5) or manual text search.'
        );
        return;
      }
      setTranscript('');
      setVoiceStateSynced('listening');
      startWebSpeechSession();
    } else {
      setTranscript('');
      setVoiceStateSynced('listening');
      await startGeminiAudioRecorder();
    }
  };

  const handlePauseRecording = () => {
    if (voiceStateRef.current !== 'listening') return;
    setVoiceStateSynced('paused');
    clearRestartTimer();

    if (voiceEngine === 'webspeech') {
      commitSessionFinals();
      setInterimText('');
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
  };

  const handleResumeRecording = () => {
    if (voiceStateRef.current !== 'paused') return;
    setErrorMessage(null);
    setVoiceStateSynced('listening');

    if (voiceEngine === 'webspeech') {
      startWebSpeechSession();
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
  };

  const handleCancelRecording = () => {
    setVoiceStateSynced('idle');
    clearRestartTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    stopMediaTracks();
    audioChunksRef.current = [];
    committedTextRef.current = '';
    sessionFinalsRef.current = '';
    setInterimText('');
    setPendingVoiceCredit(false);
    setErrorMessage(null);
    setTranscript(preRecordingTranscriptRef.current);
  };

  const handleDoneRecording = async () => {
    clearRestartTimer();

    if (voiceEngine === 'webspeech') {
      setVoiceStateSynced('idle');
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      commitSessionFinals();
      const finalTranscript = joinTranscriptParts(committedTextRef.current, interimText).trim();
      setInterimText('');

      if (!finalTranscript) {
        setTranscript(preRecordingTranscriptRef.current);
        setPendingVoiceCredit(false);
        setVoiceStateSynced('error');
        setErrorMessage('No speech captured before stopping. No voice search credit deducted.');
        return;
      }

      setTranscript(finalTranscript);
      setDraftParsed(parseVoiceOrTextQuery(finalTranscript, language));
      setPendingVoiceCredit(true);
      return;
    }

    // Gemini Audio Transcribe flow
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      stopMediaTracks();
      setVoiceStateSynced('idle');
      return;
    }

    setVoiceStateSynced('transcribing');

    const audioBlob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        resolve(new Blob(audioChunksRef.current, { type: mime }));
      };
      recorder.stop();
    });
    stopMediaTracks();

    if (audioBlob.size < 400) {
      setTranscript(preRecordingTranscriptRef.current);
      setVoiceStateSynced('error');
      setErrorMessage('Recorded audio was too short. No voice search credit deducted.');
      return;
    }

    try {
      const audioBase64 = await blobToBase64(audioBlob);
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: audioBlob.type || 'audio/webm',
          language,
        }),
      });
      const data = (await response.json()) as { transcript?: string; error?: string };

      if (!response.ok || data.error) {
        setTranscript(preRecordingTranscriptRef.current);
        setVoiceStateSynced('error');
        setErrorMessage(data.error || 'Transcription failed. Try Live Speech or text search.');
        return;
      }

      const transcribed = (data.transcript || '').trim();
      if (!transcribed) {
        setTranscript(preRecordingTranscriptRef.current);
        setVoiceStateSynced('error');
        setErrorMessage('No spoken words detected in audio. No voice search credit deducted.');
        return;
      }

      setTranscript(transcribed);
      setDraftParsed(parseVoiceOrTextQuery(transcribed, language));
      setPendingVoiceCredit(true);
      setVoiceStateSynced('idle');
    } catch {
      setTranscript(preRecordingTranscriptRef.current);
      setVoiceStateSynced('error');
      setErrorMessage('Network error while transcribing audio. Try Live Speech or text search.');
    }
  };

  const handleTranscriptEdit = (val: string) => {
    setTranscript(val);
    if (voiceState === 'error') setVoiceStateSynced('idle');
    if (val.trim()) {
      setDraftParsed(parseVoiceOrTextQuery(val, 'en-IN'));
    } else {
      setDraftParsed(null);
    }
  };

  const handleConfirmSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = transcript.trim();
    if (!cleaned) {
      setVoiceStateSynced('error');
      setErrorMessage('Please speak or type your room requirements before searching.');
      return;
    }

    const source: 'voice' | 'manual' = pendingVoiceCredit ? 'voice' : 'manual';
    if (source === 'voice' && !isPlusPlan && remainingFreeSearches <= 0) {
      onOpenPlans();
      return;
    }

    const parsed = draftParsed || parseVoiceOrTextQuery(cleaned, 'en-IN');
    if (parsed.unsupportedLocationNotice && !parsed.state && !parsed.city && !parsed.location) {
      setVoiceStateSynced('error');
      setErrorMessage(parsed.unsupportedLocationNotice);
      return;
    }
    setDraftParsed(parsed);
    setPendingVoiceCredit(false);
    setErrorMessage(null);
    setVoiceStateSynced('idle');
    onApplyParsedQuery(parsed, source);
  };

  const handleTrySample = (sampleText: string) => {
    if (voiceStateRef.current === 'listening' || voiceStateRef.current === 'paused') {
      handleCancelRecording();
    }
    setErrorMessage(null);
    setVoiceStateSynced('idle');
    setPendingVoiceCredit(false);
    setTranscript(sampleText);
    setDraftParsed(parseVoiceOrTextQuery(sampleText, 'en-IN'));
  };

  const updateDraftField = <K extends keyof ParsedVoiceQuery>(
    field: K,
    value: ParsedVoiceQuery[K]
  ) => {
    setDraftParsed((prev) => {
      const base = prev || parseVoiceOrTextQuery(transcript, language);
      return { ...base, [field]: value };
    });
  };

  const handleDraftStateChange = (nextStateVal: string) => {
    const nextState = (nextStateVal || null) as SupportedState | null;
    setDraftParsed((prev) => {
      const base = prev || parseVoiceOrTextQuery(transcript, language);
      const validCities = nextState ? getCitiesForState(nextState) : getCitiesForState('All');
      const keepCity = base.city && validCities.includes(base.city) ? base.city : null;
      const validLocalities = getLocalitiesForCity(keepCity, nextState || 'All');
      const keepLoc = base.location && validLocalities.includes(base.location) ? base.location : null;
      return {
        ...base,
        state: nextState,
        city: keepCity,
        location: keepLoc,
        unsupportedLocationNotice: null,
      };
    });
  };

  const handleDraftCityChange = (nextCityVal: string) => {
    const nextCity = (nextCityVal || null) as SupportedCity | null;
    setDraftParsed((prev) => {
      const base = prev || parseVoiceOrTextQuery(transcript, language);
      const nextState = nextCity ? getStateForCity(nextCity) : base.state;
      const validLocalities = getLocalitiesForCity(nextCity, nextState || 'All');
      const keepLoc = base.location && validLocalities.includes(base.location) ? base.location : null;
      return {
        ...base,
        state: nextState,
        city: nextCity,
        location: keepLoc,
        unsupportedLocationNotice: null,
      };
    });
  };

  const handleDraftLocalityChange = (nextLocVal: string) => {
    const nextLoc = nextLocVal || null;
    setDraftParsed((prev) => {
      const base = prev || parseVoiceOrTextQuery(transcript, language);
      if (!nextLoc) {
        return { ...base, location: null, unsupportedLocationNotice: null };
      }
      const info = getCityAndStateForLocality(nextLoc);
      return {
        ...base,
        state: info?.state || base.state,
        city: info?.city || base.city,
        location: info?.locality || nextLoc,
        unsupportedLocationNotice: null,
      };
    });
  };

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');
  const isRecordingUI =
    voiceState === 'listening' || voiceState === 'paused' || voiceState === 'transcribing';

  return (
    <section className="border-b border-slate-200 bg-gradient-to-b from-slate-50/70 via-white to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left column: Welcome & Continuous Voice Microphone CTA */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <p className="text-xs sm:text-sm font-medium text-violet-700">
                  Voice-First Flat & Roommate Matching · Andhra Pradesh & Telangana
                </p>

                {isFirebaseAvailable && (
                  <div>
                    {firebaseUser ? (
                      <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                        <Cloud className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span className="truncate max-w-[160px] font-medium text-slate-800">
                          {firebaseUser.displayName || firebaseUser.email}
                        </span>
                        <button
                          type="button"
                          onClick={onSignOut}
                          className="text-xs font-semibold text-violet-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={onSignInWithGoogle}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 bg-white hover:border-violet-300 hover:text-violet-700 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5 text-violet-700" aria-hidden="true" />
                        <span>Sign in with Google</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <h1
                className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12] max-w-2xl"
                style={{ textWrap: 'balance' }}
              >
                Find a Room, Find Your Vibe!
              </h1>
              <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                Speak naturally in English. Continuous voice recognition stays active across pauses
                until you tap Finish Speaking, or record audio for studio transcription.
              </p>
            </div>

            {/* Prominent Voice Controls */}
            <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-slate-100 text-xs sm:text-sm font-semibold text-violet-700">
                  English (India) · en-IN
                </span>

                {/* Engine Switcher: Web Speech Continuous vs Gemini 3.5 Audio Transcribe */}
                <div
                  role="group"
                  aria-label="Speech input engine"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
                >
                  <button
                    type="button"
                    disabled={isRecordingUI}
                    onClick={() => setVoiceEngine('webspeech')}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                      voiceEngine === 'webspeech'
                        ? 'bg-white text-blue-900 font-semibold shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Live Speech
                  </button>
                  <button
                    type="button"
                    disabled={isRecordingUI}
                    onClick={() => setVoiceEngine('gemini-audio')}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 ${
                      voiceEngine === 'gemini-audio'
                        ? 'bg-white text-violet-700 font-semibold shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Transcribe Audio</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 mb-4">
                <span>
                  {voiceEngine === 'webspeech'
                    ? `Continuous Web Speech (${language})`
                    : `Microphone Audio Capture → Gemini Transcribe (${language})`}
                </span>
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="font-medium text-slate-600 hover:text-violet-700 tabular-nums cursor-pointer"
                >
                  {isPlusPlan
                    ? 'Vibe Plus · Unlimited'
                    : `${remainingFreeSearches} of ${monthlyFreeLimit} searches remaining`}
                </button>
              </div>

              {/* Idle/Error State vs Active Listening / Paused / Transcribing State */}
              {!isRecordingUI ? (
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="min-h-[60px] w-full sm:w-auto px-6 py-4 rounded-2xl bg-violet-700 hover:bg-violet-800 text-white font-display font-bold text-base inline-flex items-center justify-center gap-3 shadow-lg shadow-violet-700/20 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                  >
                    <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
                    <span>Find your roommate by voice</span>
                  </button>

                  <div className="text-xs sm:text-sm text-slate-600 text-center sm:text-left">
                    <p className="font-medium text-slate-800">
                      {voiceEngine === 'webspeech'
                        ? speechApiSupported
                          ? 'Continuous Live Transcription Ready'
                          : 'Web Speech Unsupported — Try Transcribe Audio or Text'
                        : 'Studio Audio Transcription Ready'}
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {remainingFreeSearches > 0 || isPlusPlan
                        ? 'Stays active across pauses until you tap Finish Speaking.'
                        : 'Free monthly voice limit reached — manual text search remains unlimited.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative flex items-center justify-center w-11 h-11 rounded-xl bg-violet-700 text-white shrink-0">
                        {voiceState === 'listening' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-xl bg-violet-600 animate-voice-ring pointer-events-none"
                          />
                        )}
                        {voiceState === 'transcribing' ? (
                          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Mic className="relative w-5 h-5" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <p className="font-display font-bold text-sm text-slate-900">
                          {voiceState === 'listening'
                            ? voiceEngine === 'webspeech'
                              ? 'Listening continuously…'
                              : 'Recording audio…'
                            : voiceState === 'paused'
                            ? 'Recording paused'
                            : 'Transcribing your audio…'}
                        </p>
                        <p className="text-xs text-slate-600 font-mono tabular-nums">
                          {mins}:{secs} · {language}
                        </p>
                      </div>
                      <AudioWaveform active={voiceState === 'listening'} mode="listening" />
                    </div>

                    {voiceState !== 'transcribing' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {voiceState === 'listening' ? (
                          <button
                            type="button"
                            onClick={handlePauseRecording}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleResumeRecording}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-violet-300 bg-white hover:bg-violet-50 text-violet-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Resume</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleCancelRecording}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleDoneRecording}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>Finish Speaking</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Live Interim + Final Transcription Box */}
                  <div
                    aria-live="polite"
                    className="rounded-xl bg-white border border-violet-200/80 p-3.5 min-h-[68px] text-sm leading-relaxed"
                  >
                    {voiceState === 'transcribing' ? (
                      <span className="text-violet-800 font-medium">
                        Processing recorded audio with Gemini transcription…
                      </span>
                    ) : voiceEngine === 'gemini-audio' ? (
                      <span className="text-slate-600">
                        {voiceState === 'paused'
                          ? 'Audio capture paused. Tap Resume to keep speaking or Finish Speaking to transcribe.'
                          : 'Capturing microphone audio. Speak freely and tap Finish Speaking when done.'}
                      </span>
                    ) : transcript || interimText ? (
                      <>
                        <span className="text-slate-900 font-medium">{transcript}</span>
                        {interimText && (
                          <span className="text-violet-700/80 italic">
                            {transcript ? ' ' : ''}
                            {interimText}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Speak naturally — short pauses won’t stop recording. Tap Finish Speaking when done.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {pendingVoiceCredit && !isRecordingUI && (
                <div className="mt-4 p-3 rounded-xl bg-violet-50 border border-violet-200 text-xs sm:text-sm text-violet-950">
                  Transcript ready. Edit text or extracted fields if needed, then click{' '}
                  <strong>Confirm & Find Matches</strong>.
                </div>
              )}

              {/* Editable Transcript / Unlimited Manual Text Fallback */}
              <form onSubmit={handleConfirmSearch} className="mt-5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="voice-transcript-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Transcript / Manual Text Search (Editable · Unlimited Text Mode)
                  </label>
                  {pendingVoiceCredit && (
                    <span className="text-[11px] font-medium text-violet-700">
                      Voice Search Ready (-1 voice credit on confirm)
                    </span>
                  )}
                </div>
                <textarea
                  id="voice-transcript-input"
                  ref={voiceInputRef}
                  rows={2}
                  value={transcript}
                  onChange={(e) => handleTranscriptEdit(e.target.value)}
                  placeholder="E.g. Find me a flat in Madhurawada, Visakhapatnam or Gachibowli, Hyderabad under 8000 rupees."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-700 focus:outline-none transition-colors resize-none"
                />

                {/* Quick Sample Voice Triggers + Submit */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Samples:
                    </span>
                    {ENGLISH_SAMPLE_QUERIES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => handleTrySample(sample.text)}
                        className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:border-violet-300 hover:text-violet-700 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!transcript.trim() || isRecordingUI}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-950 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {pendingVoiceCredit ? 'Confirm & Find Matches' : 'Search Text & Apply'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right column: Interpreted Requirements Confirmation Card */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Interpreted Requirements
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Edit extracted preferences before applying filters
                    </p>
                  </div>
                  <Sparkles className="w-5 h-5 text-violet-700 shrink-0" aria-hidden="true" />
                </div>

                {draftParsed ? (
                  <div className="mt-5 space-y-3.5">
                    {draftParsed.unsupportedLocationNotice && (
                      <div
                        role="alert"
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{draftParsed.unsupportedLocationNotice}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="parsed-state"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          State (AP & TS Only)
                        </label>
                        <select
                          id="parsed-state"
                          value={draftParsed.state || ''}
                          onChange={(e) => handleDraftStateChange(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any State (AP & TS)</option>
                          {SUPPORTED_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="parsed-city"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          City
                        </label>
                        <select
                          id="parsed-city"
                          value={draftParsed.city || ''}
                          onChange={(e) => handleDraftCityChange(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any City</option>
                          {getCitiesForState(draftParsed.state || 'All').map((ct) => (
                            <option key={ct} value={ct}>
                              {ct}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="parsed-location"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Locality
                        </label>
                        <select
                          id="parsed-location"
                          value={draftParsed.location || ''}
                          onChange={(e) => handleDraftLocalityChange(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any Locality</option>
                          {getLocalitiesForCity(
                            draftParsed.city,
                            draftParsed.state || 'All'
                          ).map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="parsed-rent"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Maximum Rent (₹/mo)
                        </label>
                        <input
                          id="parsed-rent"
                          type="number"
                          min={3000}
                          max={40000}
                          step={500}
                          value={draftParsed.maxRent ?? ''}
                          placeholder="Any budget"
                          onChange={(e) =>
                            updateDraftField(
                              'maxRent',
                              e.target.value ? Number(e.target.value) : null
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold font-mono tabular-nums text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="parsed-furnishing"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Furnishing Preference
                        </label>
                        <select
                          id="parsed-furnishing"
                          value={draftParsed.furnishing || ''}
                          onChange={(e) =>
                            updateDraftField(
                              'furnishing',
                              (e.target.value as FurnishingType) || null
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any Furnishing</option>
                          <option value="Fully Furnished">Fully Furnished</option>
                          <option value="Semi-Furnished">Semi-Furnished</option>
                          <option value="Unfurnished">Unfurnished</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="parsed-routine"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Work / Study Routine
                        </label>
                        <select
                          id="parsed-routine"
                          value={draftParsed.workRoutine || ''}
                          onChange={(e) =>
                            updateDraftField(
                              'workRoutine',
                              (e.target.value as WorkRoutine) || null
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any Routine</option>
                          <option value="9-to-6 Office">9-to-6 Office</option>
                          <option value="Hybrid / Tech">Hybrid / Tech</option>
                          <option value="Work From Home">Work From Home</option>
                          <option value="College Lectures">College Lectures</option>
                          <option value="Rotational Shift">Rotational Shift</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="parsed-food"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Food Preference
                        </label>
                        <select
                          id="parsed-food"
                          value={draftParsed.foodPreference || ''}
                          onChange={(e) =>
                            updateDraftField(
                              'foodPreference',
                              (e.target.value as FoodPreference) || null
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any Food Habit</option>
                          <option value="Vegetarian">Vegetarian</option>
                          <option value="Eggetarian">Eggetarian</option>
                          <option value="Non-Vegetarian">Non-Vegetarian</option>
                          <option value="Flexible">Flexible</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="parsed-sleep"
                          className="block text-xs font-medium text-slate-500 mb-1"
                        >
                          Sleeping Habit
                        </label>
                        <select
                          id="parsed-sleep"
                          value={draftParsed.sleepingHabit || ''}
                          onChange={(e) =>
                            updateDraftField(
                              'sleepingHabit',
                              (e.target.value as SleepHabit) || null
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                        >
                          <option value="">Any Sleep Routine</option>
                          <option value="Early Sleeper">Early Sleeper</option>
                          <option value="Night Owl">Night Owl</option>
                          <option value="Flexible">Flexible</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="parsed-lifestyle"
                        className="block text-xs font-medium text-slate-500 mb-1"
                      >
                        Other Lifestyle Preferences (Comma-separated)
                      </label>
                      <input
                        id="parsed-lifestyle"
                        type="text"
                        value={draftParsed.lifestylePreferences.join(', ')}
                        placeholder="e.g. Smoke-Free, Quiet & Tidy, Fitness Routine"
                        onChange={(e) =>
                          updateDraftField(
                            'lifestylePreferences',
                            e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                          )
                        }
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Speak or type a room request to extract structured requirements automatically.
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                {activeParsedQuery ? (
                  <button
                    type="button"
                    onClick={onClearParsedQuery}
                    className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Voice Filter</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    {draftParsed?.confidenceLabel || 'Ready to interpret'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => handleConfirmSearch()}
                  disabled={!transcript.trim() || isRecordingUI}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Apply Requirements</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
