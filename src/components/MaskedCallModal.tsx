import React, { useEffect, useState } from 'react';
import { PhoneOff, Mic, MicOff, Volume2, ShieldCheck, Lock } from 'lucide-react';
import { FlatListing } from '../types';

interface MaskedCallModalProps {
  listing: FlatListing;
  onClose: () => void;
}

export const MaskedCallModal: React.FC<MaskedCallModalProps> = ({ listing, onClose }) => {
  const roommate = listing.roommates[0];
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [status, setStatus] = useState<'connecting' | 'connected'>('connecting');

  useEffect(() => {
    const connectTimer = setTimeout(() => {
      setStatus('connected');
    }, 1200);
    return () => clearTimeout(connectTimer);
  }, []);

  useEffect(() => {
    if (status !== 'connected') return;
    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [status]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="masked-call-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-slate-900 text-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-800 text-center">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 mb-4">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Privacy-Masked Relay Call</span>
        </div>

        <div className="w-20 h-20 rounded-full bg-violet-700/30 border border-violet-500/40 mx-auto flex items-center justify-center font-display text-2xl font-bold text-white">
          {roommate?.name.charAt(0) || 'R'}
        </div>

        <h2 id="masked-call-title" className="mt-4 font-display text-xl font-bold">
          {roommate?.name || 'Roommate'}
        </h2>
        <p className="text-xs text-slate-400 mt-1">{listing.location} · {listing.bhk}</p>

        <div className="mt-4 py-2.5 px-4 rounded-xl bg-slate-800/80 border border-slate-700 inline-block">
          <p className="font-mono text-sm font-semibold tabular-nums text-violet-200">
            {roommate?.maskedRelayNumber || '+91 40-XXXX-4910'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Number masking keeps personal phone numbers private
          </p>
        </div>

        <p className="mt-5 font-mono text-sm tabular-nums text-emerald-400 font-medium">
          {status === 'connecting' ? 'Connecting via masked relay…' : `Relay Active · ${mins}:${secs}`}
        </p>

        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={muted}
            className={`min-w-[52px] min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] transition-colors cursor-pointer ${
              muted ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="End masked call"
            className="min-w-[64px] min-h-[52px] px-5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            aria-label={speaker ? 'Turn off speaker' : 'Turn on speaker'}
            aria-pressed={speaker}
            className={`min-w-[52px] min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] transition-colors cursor-pointer ${
              speaker ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Protected voice relay — real phone numbers stay hidden</span>
        </div>
      </div>
    </div>
  );
};
