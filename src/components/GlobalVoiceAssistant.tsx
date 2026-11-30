import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  X,
  Volume2,
  VolumeX,
  Square,
  RotateCcw,
  Send,
  Pause,
  Play,
  Check,
  Sparkles,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { AssistantAction, AssistantResolution, LanguageCode, UserProfile } from '../types';
import { AssistantContext, processAssistantUtterance } from '../utils/assistantRouter';
import { joinTranscriptParts, useContinuousSpeech } from '../utils/speech';
import { AudioWaveform } from './AudioWaveform';

interface AssistantHistoryItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: LanguageCode;
  actionSummary?: string;
}

interface GlobalVoiceAssistantProps {
  language?: LanguageCode;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  isSpeaking: boolean;
  voiceNotice?: string | null;
  onClearVoiceNotice?: () => void;
  onReplayLast?: () => void;
  onSpeak: (text: string, lang: LanguageCode) => void;
  onStopSpeaking: () => void;
  context: AssistantContext;
  onPreviewProfileDraft?: (patch: Partial<UserProfile>) => void;
  onCancelPendingAction?: (action: AssistantAction) => void;
  onExecuteAction: (action: AssistantAction) => string | void;
}

function getContextExamples(ctx: AssistantContext): string[] {
  if (ctx.selectedListing) {
    return [
      'Tell me more about this flat',
      'What is the monthly rent?',
      'Send a message to this roommate',
    ];
  }

  if (ctx.activeTab === 'messages') {
    return [
      'Read the latest message',
      'Ask whether the room is available',
      'Go to Discover',
    ];
  }

  if (ctx.activeTab === 'profile') {
    return [
      'Change my preferred location to Tirupati',
      'My name is Rahul, age 24, city Visakhapatnam, budget 9500',
      'Update my maximum budget to 9000',
    ];
  }

  return [
    'Find me a flat in Madhurawada, Visakhapatnam',
    'I want a roommate in Gachibowli, Hyderabad',
    'Show me rooms in Vijayawada under 8,000 rupees',
  ];
}

export const GlobalVoiceAssistant: React.FC<GlobalVoiceAssistantProps> = ({
  language = 'en-IN',
  autoSpeak,
  onToggleAutoSpeak,
  isSpeaking,
  voiceNotice,
  onClearVoiceNotice,
  onReplayLast,
  onSpeak,
  onStopSpeaking,
  context,
  onPreviewProfileDraft,
  onCancelPendingAction,
  onExecuteAction,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingResolution, setPendingResolution] = useState<AssistantResolution | null>(null);
  const [history, setHistory] = useState<AssistantHistoryItem[]>([
    {
      id: 'init-welcome',
      role: 'assistant',
      text: 'Hi! I am your Roommate Match voice assistant. Ask me to filter flats, explain a listing, read or send messages, update your profile, or switch pages.',
      language: 'en-IN',
    },
  ]);

  const speech = useContinuousSpeech(language);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [history.length, isProcessing, pendingResolution]);

  const contextLabel = context.selectedListing
    ? `Viewing: ${context.selectedListing.title}`
    : context.activeTab === 'messages' && context.activeThread
    ? `Chatting with: ${context.activeThread.roommateName}`
    : `Page: ${context.activeTab.charAt(0).toUpperCase() + context.activeTab.slice(1)}`;

  const handleConfirmPending = () => {
    if (!pendingResolution) return;
    const outcome = onExecuteAction(pendingResolution.action);
    const confirmNote =
      typeof outcome === 'string' && outcome
        ? outcome
        : 'Done! Confirmed and executed.';
    setPendingResolution(null);
    setHistory((prev) => [
      ...prev,
      {
        id: `ast-done-${Date.now()}`,
        role: 'assistant',
        text: confirmNote,
        language,
      },
    ]);
    if (autoSpeak) onSpeak(confirmNote, language);
  };

  const handleCancelPending = () => {
    if (!pendingResolution) return;
    onCancelPendingAction?.(pendingResolution.action);
    setPendingResolution(null);
    const msg = 'Cancelled — changes were discarded and nothing was saved.';
    setHistory((prev) => [
      ...prev,
      { id: `ast-cancel-${Date.now()}`, role: 'assistant', text: msg, language },
    ]);
    if (autoSpeak) onSpeak(msg, language);
  };

  const submitCommand = async (rawCommand: string) => {
    const trimmed = rawCommand.trim();
    if (!trimmed || isProcessing) return;

    onStopSpeaking();
    setInputText('');

    // Voice confirmation shortcut when a confirmation card is open
    if (pendingResolution) {
      const lower = trimmed.toLowerCase();
      if (/^(yes|confirm|save|save it|yes save|yes,? save my profile|ok|okay|sure|do it|send it)[!.\s]*$/i.test(lower)) {
        setHistory((prev) => [
          ...prev,
          { id: `usr-${Date.now()}`, role: 'user', text: trimmed, language },
        ]);
        handleConfirmPending();
        return;
      }
      if (/^(no|cancel|stop|dont|don't|discard)[!.\s]*$/i.test(lower)) {
        setHistory((prev) => [
          ...prev,
          { id: `usr-${Date.now()}`, role: 'user', text: trimmed, language },
        ]);
        handleCancelPending();
        return;
      }
    }

    setHistory((prev) => [
      ...prev,
      { id: `usr-${Date.now()}`, role: 'user', text: trimmed, language },
    ]);
    setIsProcessing(true);

    try {
      const resolution = await processAssistantUtterance(trimmed, language, context);

      if (resolution.action.type === 'update_profile' && resolution.action.profilePatch) {
        // Immediately navigate to Profile and populate draft form fields before saving
        onPreviewProfileDraft?.(resolution.action.profilePatch);
      }

      if (resolution.requiresConfirmation && resolution.action.type !== 'none') {
        setPendingResolution(resolution);
      } else if (resolution.action.type !== 'none') {
        onExecuteAction(resolution.action);
      }

      setHistory((prev) => [
        ...prev,
        {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          text: resolution.spokenReply,
          language,
          actionSummary:
            resolution.action.type !== 'none' && !resolution.requiresConfirmation
              ? `Executed: ${resolution.action.type.replace(/_/g, ' ')}`
              : resolution.action.type === 'update_profile'
              ? 'Populated Profile form — awaiting save confirmation'
              : undefined,
        },
      ]);

      if (autoSpeak) {
        onSpeak(resolution.spokenReply, language);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenAndListen = () => {
    setIsOpen(true);
    onStopSpeaking();
    speech.start('');
  };

  const handleFinishVoiceToEdit = () => {
    const captured = speech.finish();
    if (!captured) {
      speech.setErrorMessage('No speech detected before stopping.');
      return;
    }
    setInputText((prev) => joinTranscriptParts(prev, captured));
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleFinishVoiceAndSend = () => {
    const captured = speech.finish();
    if (!captured) {
      speech.setErrorMessage('No speech detected before stopping.');
      return;
    }
    const full = joinTranscriptParts(inputText, captured);
    void submitCommand(full);
  };

  const isListeningUI = speech.speechState === 'listening' || speech.speechState === 'paused';
  const mins = String(Math.floor(speech.elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(speech.elapsedSeconds % 60).padStart(2, '0');
  const quickExamples = getContextExamples(context);

  return (
    <>
      {/* Persistent Global Voice Assistant Floating Button */}
      <div className="fixed bottom-18 md:bottom-6 right-4 sm:right-6 z-[55] flex items-center gap-2">
        {isSpeaking && !isOpen && (
          <button
            type="button"
            onClick={onStopSpeaking}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-slate-900 text-white text-xs font-semibold shadow-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Stop Voice</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Global Voice Assistant"
          className="min-h-[52px] px-4 py-3 rounded-2xl bg-violet-700 hover:bg-violet-800 text-white shadow-xl shadow-violet-900/25 border border-violet-500/30 inline-flex items-center gap-2.5 font-display font-bold text-xs sm:text-sm transition-transform hover:scale-[1.02] cursor-pointer"
        >
          <span className="relative flex items-center justify-center">
            {isListeningUI && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-white/40 animate-voice-ring pointer-events-none"
              />
            )}
            <Mic className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline">Voice Assistant</span>
        </button>
      </div>

      {/* Conversational Assistant Overlay */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Roommate Match Global Voice Assistant"
          className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-700 shrink-0" aria-hidden="true" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Roommate Match Voice Assistant
                  </h2>
                </div>
                <p className="text-xs text-violet-700 font-medium truncate mt-0.5">
                  Context: {contextLabel}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-slate-200/70 text-[11px] font-semibold text-slate-700">
                  English (en-IN)
                </span>

                <button
                  type="button"
                  onClick={onToggleAutoSpeak}
                  aria-label={autoSpeak ? 'Mute spoken replies' : 'Unmute spoken replies'}
                  title={autoSpeak ? 'Mute speech' : 'Unmute speech'}
                  className={`min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                    autoSpeak
                      ? 'bg-violet-50 border-violet-300 text-violet-700'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isListeningUI) speech.cancel();
                    setIsOpen(false);
                  }}
                  aria-label="Close voice assistant"
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-200/70 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Speaking Status Bar */}
            {isSpeaking && (
              <div className="px-5 py-2 bg-blue-900 text-white flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <AudioWaveform active compact mode="speaking" />
                  <span className="font-semibold">Speaking response aloud…</span>
                </div>
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {/* Unavailable Browser TTS Voice Notice */}
            {voiceNotice && (
              <div
                role="alert"
                className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>{voiceNotice}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onReplayLast && (
                    <button
                      type="button"
                      onClick={onReplayLast}
                      className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 font-semibold text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Retry Audio</span>
                    </button>
                  )}
                  {onClearVoiceNotice && (
                    <button
                      type="button"
                      onClick={onClearVoiceNotice}
                      aria-label="Dismiss voice notice"
                      className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Conversation History */}
            <div className="flex-1 p-5 overflow-y-auto space-y-3.5 min-h-[220px] max-h-[340px]">
              {history.map((item) => {
                const isUser = item.role === 'user';
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-violet-700 text-white rounded-br-sm'
                          : 'bg-slate-100 text-slate-900 rounded-bl-sm'
                      }`}
                    >
                      {item.text}
                    </div>
                    {!isUser && (
                      <div className="mt-1 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onSpeak(item.text, item.language)}
                          className="text-[11px] font-semibold text-violet-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Replay</span>
                        </button>
                        {item.actionSummary && (
                          <span className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>{item.actionSummary}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {isProcessing && (
                <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-100 rounded-2xl px-4 py-2.5 w-fit">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-700" aria-hidden="true" />
                  <span>Thinking & preparing action…</span>
                </div>
              )}

              {pendingResolution && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-amber-950">
                      {pendingResolution.action.type === 'update_profile' ||
                      pendingResolution.action.type === 'save_profile'
                        ? 'Confirm Saving Profile'
                        : 'Confirmation Required'}
                    </p>
                    {pendingResolution.extractedFieldsSummary &&
                    pendingResolution.extractedFieldsSummary.length > 0 ? (
                      <ul className="mt-1.5 space-y-0.5 text-xs text-amber-900 list-disc list-inside">
                        {pendingResolution.extractedFieldsSummary.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-amber-900 mt-0.5">
                        {pendingResolution.confirmationSummary || pendingResolution.spokenReply}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmPending}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {pendingResolution.action.type === 'update_profile' ||
                        pendingResolution.action.type === 'save_profile'
                          ? 'Confirm & Save Profile'
                          : 'Confirm & Execute'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelPending}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              <div ref={logEndRef} />
            </div>

            {/* Bottom Controls: Listening Box + Editable Input + Examples */}
            <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/70 space-y-3">
              {isListeningUI ? (
                <div className="rounded-2xl border border-violet-200 bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <AudioWaveform active={speech.speechState === 'listening'} mode="listening" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {speech.speechState === 'listening'
                            ? 'Listening continuously…'
                            : 'Listening paused'}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {mins}:{secs} · {language}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {speech.speechState === 'listening' ? (
                        <button
                          type="button"
                          onClick={speech.pause}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={speech.resume}
                          className="min-h-[34px] px-2.5 rounded-lg border border-violet-300 bg-white text-xs font-semibold text-violet-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Resume</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={speech.cancel}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:text-rose-700 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFinishVoiceToEdit}
                        className="min-h-[34px] px-3 rounded-lg border border-blue-900 bg-white text-xs font-semibold text-blue-900 cursor-pointer"
                      >
                        Finish & Edit
                      </button>
                      <button
                        type="button"
                        onClick={handleFinishVoiceAndSend}
                        className="min-h-[34px] px-3 rounded-lg bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Finish & Send</span>
                      </button>
                    </div>
                  </div>

                  <div
                    aria-live="polite"
                    className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs sm:text-sm min-h-[42px]"
                  >
                    {speech.transcript || speech.interimText ? (
                      <>
                        <span className="text-slate-900 font-medium">{speech.transcript}</span>
                        {speech.interimText && (
                          <span className="text-violet-700/80 italic">
                            {speech.transcript ? ' ' : ''}
                            {speech.interimText}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Speak naturally in English (en-IN) — tap Finish & Edit or Finish & Send when done.
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenAndListen}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>Tap to Speak</span>
                  </button>

                  <div className="flex flex-wrap gap-1.5">
                    {quickExamples.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        disabled={isProcessing}
                        onClick={() => void submitCommand(ex)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-violet-300 text-[11px] font-medium text-slate-700 cursor-pointer"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {speech.errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>{speech.errorMessage}</span>
                </div>
              )}

              {/* Editable Transcript / Command Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitCommand(inputText);
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitCommand(inputText);
                    }
                  }}
                  placeholder="Edit recognized speech or type any command/question..."
                  aria-label="Assistant transcript or command"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-700 focus:outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isProcessing || isListeningUI}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-950 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Run</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
