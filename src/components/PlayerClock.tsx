import React, { useSyncExternalStore } from 'react';

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface PlayerClockProps {
  isTurn: boolean;
  getTimeMs: () => number;
  subscribe: (onStoreChange: () => void) => () => void;
}

export const PlayerClock: React.FC<PlayerClockProps> = React.memo(
  ({ isTurn, getTimeMs, subscribe }) => {
    const clockMs = useSyncExternalStore(subscribe, getTimeMs, getTimeMs);

    return (
      <div
        className={`px-2.5 py-0.5 rounded-md font-mono-tabular text-sm font-semibold shrink-0 border ${
          isTurn
            ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
            : 'bg-[#12151A] text-gray-300 border-white/8'
        }`}
      >
        {formatClock(clockMs)}
      </div>
    );
  },
);

PlayerClock.displayName = 'PlayerClock';
