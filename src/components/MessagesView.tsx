import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  PhoneCall,
  Flag,
  MessageSquare,
  Mic,
  Volume2,
  VolumeX,
  Square,
  RotateCcw,
  Pause,
  Play,
  Check,
  X,
  AlertCircle,
  Loader2,
  Info,
} from 'lucide-react';
import { ChatThread, FlatListing, LanguageCode } from '../types';
import { getSuggestedQuestionsForListing } from '../utils/chatResponder';
import { joinTranscriptParts, useContinuousSpeech } from '../utils/speech';
import { AudioWaveform } from './AudioWaveform';

interface MessagesViewProps {
  threads: ChatThread[];
  activeListingId: string | null;
  listings: FlatListing[];
  language?: LanguageCode;
  autoSpeakReplies: boolean;
  onToggleAutoSpeak: () => void;
  isSpeaking: boolean;
  voiceNotice?: string | null;
  onClearVoiceNotice?: () => void;
  onReplayLast?: () => void;
  onSpeakText: (text: string, lang: LanguageCode) => void;
  onStopSpeaking: () => void;
  replyingListingId: string | null;
  onSelectThread: (listingId: string) => void;
  onSendMessage: (
    listingId: string,
    text: string,
    options?: { language?: LanguageCode; speakReply?: boolean }
  ) => void;
  onStartMaskedCall: (listing: FlatListing) => void;
  onReportListing: (listing: FlatListing) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  threads,
  activeListingId,
  listings,
  language = 'en-IN',
  autoSpeakReplies,
  onToggleAutoSpeak,
  isSpeaking,
  voiceNotice,
  onClearVoiceNotice,
  onReplayLast,
  onSpeakText,
  onStopSpeaking,
  replyingListingId,
  onSelectThread,
  onSendMessage,
  onStartMaskedCall,
  onReportListing,
}) => {
  const [draft, setDraft] = useState('');
  const [voiceDraftReady, setVoiceDraftReady] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const speech = useContinuousSpeech(language);

  const selectedThread =
    threads.find((t) => t.listingId === activeListingId) || threads[0] || null;
  const matchedListing = selectedThread
    ? listings.find((l) => l.id === selectedThread.listingId) || null
    : null;
  const isWaitingForReply = Boolean(
    selectedThread && replyingListingId === selectedThread.listingId
  );

  const suggestedQuestions = useMemo(
    () => getSuggestedQuestionsForListing(matchedListing, language),
    [matchedListing, language]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [selectedThread?.listingId, selectedThread?.messages.length, isWaitingForReply]);

  // Cancel active mic session if user switches conversations
  useEffect(() => {
    if (speech.speechState === 'listening' || speech.speechState === 'paused') {
      speech.cancel();
    }
    setVoiceDraftReady(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThread?.listingId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !draft.trim()) return;
    onStopSpeaking();
    onSendMessage(selectedThread.listingId, draft.trim(), {
      language,
      speakReply: autoSpeakReplies,
    });
    setDraft('');
    setVoiceDraftReady(false);
  };

  const handleStartVoice = () => {
    onStopSpeaking();
    setVoiceDraftReady(false);
    speech.start('');
  };

  const handleFinishVoiceToEdit = () => {
    const finalText = speech.finish();
    if (!finalText) {
      speech.setErrorMessage('No speech detected before stopping.');
      return;
    }
    setDraft((prev) => joinTranscriptParts(prev, finalText));
    setVoiceDraftReady(true);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleFinishVoiceAndSend = () => {
    const finalText = speech.finish();
    if (!finalText || !selectedThread) {
      speech.setErrorMessage('No speech detected before stopping.');
      return;
    }
    const composed = joinTranscriptParts(draft, finalText);
    setDraft('');
    setVoiceDraftReady(false);
    onSendMessage(selectedThread.listingId, composed, {
      language,
      speakReply: autoSpeakReplies,
    });
  };

  const mins = String(Math.floor(speech.elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(speech.elapsedSeconds % 60).padStart(2, '0');
  const isRecordingUI = speech.speechState === 'listening' || speech.speechState === 'paused';

  if (threads.length === 0) {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <MessageSquare className="w-10 h-10 text-violet-700 mx-auto mb-3" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-slate-900">No Conversations Yet</h2>
          <p className="mt-2 text-sm text-slate-600">
            Connect with a roommate from Discover to start chatting safely.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            In-App Messages & Voice Chat
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Speak or type in English — get contextual answers based on each flat and roommate profile.
          </p>
        </div>

        {/* Speech Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 inline-flex items-center">
            English (India) · en-IN
          </span>

          <button
            type="button"
            onClick={onToggleAutoSpeak}
            aria-pressed={autoSpeakReplies}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              autoSpeakReplies
                ? 'bg-violet-50 border-violet-300 text-violet-800'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {autoSpeakReplies ? (
              <Volume2 className="w-3.5 h-3.5 text-violet-700" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{autoSpeakReplies ? 'Spoken Replies: On' : 'Spoken Replies: Muted'}</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <AudioWaveform active compact mode="speaking" />
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Stop Speaking</span>
            </button>
          )}
        </div>
      </div>

      {voiceNotice && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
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

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Thread Sidebar */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[240px] lg:max-h-[640px] overflow-y-auto">
          {threads.map((thread) => {
            const isSelected = selectedThread?.listingId === thread.listingId;
            const lastMsg = thread.messages[thread.messages.length - 1];
            return (
              <button
                key={thread.listingId}
                type="button"
                onClick={() => onSelectThread(thread.listingId)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-violet-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display font-bold text-sm text-slate-900 truncate">
                    {thread.roommateName}
                  </p>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {lastMsg?.timestamp || ''}
                  </span>
                </div>
                <p className="text-xs font-medium text-violet-700 truncate mt-0.5">
                  {thread.location} · {thread.listingTitle}
                </p>
                <p className="text-xs text-slate-500 truncate mt-1">
                  {lastMsg?.sender === 'user' ? 'You: ' : ''}
                  {lastMsg?.text}
                </p>
              </button>
            );
          })}
        </aside>

        {/* Active Conversation */}
        {selectedThread && (
          <div className="lg:col-span-8 flex flex-col justify-between">
            {/* Chat Header */}
            <div className="p-4 sm:px-6 border-b border-slate-200 bg-slate-50/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base text-slate-900 truncate">
                    {selectedThread.roommateName}
                    {matchedListing && (
                      <span className="ml-2 text-xs font-mono font-semibold text-violet-700">
                        ₹{matchedListing.rent.toLocaleString('en-IN')}/mo · {matchedListing.availableRooms} room open
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {selectedThread.listingTitle} · Relay: {selectedThread.maskedRelayNumber}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {matchedListing && (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartMaskedCall(matchedListing)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Masked Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReportListing(matchedListing)}
                        aria-label="Report or block user"
                        className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>
                  Listing facts come from sample flat data; assistant replies below are generated live from your conversation context.
                </span>
              </p>
            </div>

            {/* Messages Scroll */}
            <div className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[380px]">
              {selectedThread.messages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-violet-700 text-white rounded-br-sm'
                          : 'bg-slate-100 text-slate-900 rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        {msg.timestamp}
                      </span>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => onSpeakText(msg.text, language)}
                          aria-label={`Read aloud message from ${selectedThread.roommateName}`}
                          className="text-[11px] font-medium text-violet-700 hover:text-violet-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Read Aloud</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {isWaitingForReply && (
                <div className="flex items-start gap-2">
                  <div className="rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-2.5 text-xs text-slate-600 inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-700" aria-hidden="true" />
                    <span>{selectedThread.roommateName} is typing a response…</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Voice Recording Live Panel + Suggested Questions + Composer */}
            <div className="p-4 sm:px-6 border-t border-slate-200 bg-white space-y-3">
              {isRecordingUI && (
                <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <AudioWaveform active={speech.speechState === 'listening'} mode="listening" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {speech.speechState === 'listening'
                            ? 'Listening continuously…'
                            : 'Recording paused'}
                        </p>
                        <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {mins}:{secs} · {language}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {speech.speechState === 'listening' ? (
                        <button
                          type="button"
                          onClick={speech.pause}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={speech.resume}
                          className="min-h-[34px] px-2.5 rounded-lg border border-violet-300 bg-white hover:bg-violet-50 text-xs font-semibold text-violet-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Resume</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={speech.cancel}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleFinishVoiceToEdit}
                        className="min-h-[34px] px-3 rounded-lg border border-blue-900 bg-white hover:bg-blue-50 text-xs font-semibold text-blue-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Finish & Edit</span>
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
                    className="rounded-xl bg-white border border-violet-200/80 p-2.5 text-xs sm:text-sm min-h-[44px]"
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
                        Speak naturally in English (en-IN) — pauses won’t stop capture. Tap Finish & Edit or Finish & Send when done.
                      </span>
                    )}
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

              {voiceDraftReady && !isRecordingUI && draft.trim() && (
                <div className="rounded-xl bg-violet-50 border border-violet-200 px-3 py-1.5 text-xs text-violet-900">
                  Voice transcript ready below — edit if needed and press <strong>Send</strong>.
                </div>
              )}

              {/* Dynamic Suggested Questions */}
              <div className="flex flex-wrap gap-2">
                {suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isWaitingForReply}
                    onClick={() => {
                      onStopSpeaking();
                      onSendMessage(selectedThread.listingId, q, {
                        language,
                        speakReply: autoSpeakReplies,
                      });
                    }}
                    className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-200 hover:border-violet-300 hover:bg-violet-50 text-xs text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={isRecordingUI ? handleFinishVoiceToEdit : handleStartVoice}
                  aria-label={isRecordingUI ? 'Finish speaking' : 'Start voice message'}
                  title={
                    speech.isSupported
                      ? isRecordingUI
                        ? 'Finish speaking'
                        : 'Speak your message'
                      : 'Speech recognition unavailable in this browser'
                  }
                  className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                    isRecordingUI
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-violet-100 hover:bg-violet-200 text-violet-800 border border-violet-200'
                  }`}
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                </button>

                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (voiceDraftReady) setVoiceDraftReady(false);
                  }}
                  placeholder={`Message or speak to ${selectedThread.roommateName}...`}
                  aria-label="Message text"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-4 text-sm text-slate-900 focus:border-violet-700 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={!draft.trim() || isWaitingForReply}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
