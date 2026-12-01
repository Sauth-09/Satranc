import React, { useState } from 'react';
import { Swords, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { acceptGameInvite, declineGameInvite } from '../services/onlineService';

interface InviteToastProps {
  currentOnlineGameId: string | null;
  hasBottomNav?: boolean;
  onJoinedGame: (gameId: string) => void;
  onOpenFriends: () => void;
}

const TIME_LABELS: Record<string, string> = {
  untimed: 'Süresiz',
  '180+2': '3+2',
  '300+0': '5+0',
  '600+0': '10+0',
};

export const InviteToast: React.FC<InviteToastProps> = ({
  currentOnlineGameId,
  hasBottomNav = false,
  onJoinedGame,
  onOpenFriends,
}) => {
  const { profile, incomingInvites, incomingRequests } = useAuth();
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  const activeInvite = incomingInvites.find((inv) => inv.gameId !== currentOnlineGameId);
  const bottomPosClass = hasBottomNav
    ? 'bottom-20 short-landscape:bottom-14 md:bottom-5'
    : 'bottom-4';

  if (activeInvite) {
    return (
      <div
        className={`fixed ${bottomPosClass} left-3 right-3 sm:left-auto sm:right-6 sm:w-96 z-40 p-4 rounded-xl bg-[#1C2129] border border-amber-400/40 shadow-2xl space-y-3`}
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
            <Swords className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-100 truncate">
              {activeInvite.fromName} seni maça davet ediyor
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              Online Maç · {TIME_LABELS[activeInvite.timeControl] ?? activeInvite.timeControl}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const gameId = await acceptGameInvite(activeInvite, profile);
                onJoinedGame(gameId);
              } finally {
                setBusy(false);
              }
            }}
            className="flex-1 min-h-[42px] px-3 py-2 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
          >
            Maça Katıl
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await declineGameInvite(activeInvite.id).catch(() => {});
              setBusy(false);
            }}
            className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            Reddet
          </button>
        </div>
      </div>
    );
  }

  if (incomingRequests.length > 0) {
    return (
      <div
        className={`fixed ${bottomPosClass} left-3 right-3 sm:left-auto sm:right-6 sm:w-88 z-40 p-3.5 rounded-xl bg-[#1C2129] border border-white/15 shadow-2xl flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <UserPlus className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="text-xs text-gray-200 truncate">
            {incomingRequests.length} yeni arkadaşlık isteğin var
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenFriends}
          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          Görüntüle
        </button>
      </div>
    );
  }

  return null;
};
