import React from 'react';

interface AudioWaveformProps {
  active: boolean;
  mode?: 'listening' | 'speaking';
  compact?: boolean;
}

const BAR_DELAYS = ['0ms', '150ms', '300ms', '90ms', '220ms', '120ms', '260ms'];
const BAR_HEIGHTS = ['h-3', 'h-5', 'h-6', 'h-4', 'h-6', 'h-5', 'h-3'];

export const AudioWaveform: React.FC<AudioWaveformProps> = ({
  active,
  mode = 'listening',
  compact = false,
}) => {
  const barColor = mode === 'listening' ? 'bg-violet-700' : 'bg-blue-900';

  return (
    <div
      aria-hidden="true"
      className={`inline-flex items-center ${compact ? 'gap-0.5 h-5' : 'gap-1 h-7'}`}
    >
      {BAR_DELAYS.slice(0, compact ? 5 : 7).map((delay, idx) => (
        <span
          key={idx}
          style={{ animationDelay: delay }}
          className={`w-1 rounded-full transition-all ${barColor} ${
            compact ? 'h-4' : BAR_HEIGHTS[idx]
          } ${active ? 'voice-wave-bar opacity-95' : 'scale-y-30 opacity-35'}`}
        />
      ))}
    </div>
  );
};
